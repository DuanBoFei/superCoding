import type { SSEEvent, ProjectFile, ArtifactData } from '@claude-web/shared';
import type { Database } from 'sql.js';
import type { AgentEngine } from '../agent/AgentEngine.js';
import type { ChatMessage } from '../providers/types.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * ChatService manages the full send flow:
 *   persist messages -> stream -> persist result.
 *
 * On each call to send():
 *   1. Validate inputs (non-empty text, existing session)
 *   2. Save the user message to the database
 *   3. Load conversation history + project files
 *   4. Stream from the AgentEngine
 *   5. Buffer all SSE events, extract artifacts & token usage
 *   6. On 'done': persist the assistant message
 *   7. Yield all events back to the caller
 */
export class ChatService {
  constructor(
    private agentEngine: AgentEngine,
    private getDb: () => Database
  ) {}

  async *send(
    sessionId: string,
    text: string,
    model: string,
    projectId?: string
  ): AsyncGenerator<SSEEvent> {
    // 1. Validate: text must not be empty
    if (!text || text.trim().length === 0) {
      throw new Error('Text cannot be empty');
    }

    const db = this.getDb();

    // 2. Validate: session must exist
    const sessionCheck = db.exec(
      "SELECT id FROM sessions WHERE id = '" + sessionId + "'"
    );
    if (!sessionCheck || sessionCheck.length === 0 || sessionCheck[0].values.length === 0) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    // 3. Save user message
    const userMessageId = uuidv4();
    const createdAt = new Date().toISOString();
    db.run(
      "INSERT INTO messages (id, session_id, role, content, artifacts, token_usage, created_at) VALUES ('" +
        userMessageId + "', '" + sessionId + "', 'user', '" +
        text.replace(/'/g, "''") + "', '[]', NULL, '" + createdAt + "')"
    );

    // 4. Load conversation history (all messages for this session ordered by time)
    const historyResult = db.exec(
      "SELECT role, content FROM messages WHERE session_id = '" + sessionId + "' ORDER BY created_at ASC"
    );
    const messages: ChatMessage[] = [];
    if (historyResult && historyResult.length > 0) {
      for (const row of historyResult[0].values) {
        messages.push({
          role: row[0] as ChatMessage['role'],
          content: row[1] as string,
        });
      }
    }

    // 5. Load project files if projectId is provided
    let projectFiles: ProjectFile[] | undefined;
    if (projectId) {
      const filesResult = db.exec(
        "SELECT id, project_id, filename, mime_type, content, size_bytes, created_at FROM project_files WHERE project_id = '" + projectId + "'"
      );
      if (filesResult && filesResult.length > 0) {
        projectFiles = filesResult[0].values.map((row: any[]) => ({
          id: row[0],
          projectId: row[1],
          filename: row[2],
          mimeType: row[3],
          content: row[4],
          sizeBytes: row[5],
          createdAt: row[6],
        }));
      }
    }

    // 6. Call AgentEngine.run()
    const stream = this.agentEngine.run(messages, { model }, projectFiles);

    // 7. Buffer all SSE events and extract assistant message metadata
    const events: SSEEvent[] = [];
    const contentParts: string[] = [];
    const artifactBuffers = new Map<number, { lang: string; contentParts: string[] }>();
    const finalizedArtifacts: ArtifactData[] = [];
    let doneUsage: { input: number; output: number } | null = null;

    for await (const event of stream) {
      events.push(event);

      switch (event.type) {
        case 'text_delta':
          contentParts.push(event.content);
          // Also feed into active (unfinalized) artifact buffers
          for (const [, buf] of artifactBuffers) {
            buf.contentParts.push(event.content);
          }
          break;

        case 'artifact_start':
          artifactBuffers.set(event.position, {
            lang: event.lang,
            contentParts: [],
          });
          break;

        case 'artifact_end': {
          const buf = artifactBuffers.get(event.position);
          if (buf) {
            finalizedArtifacts.push({
              lang: buf.lang,
              content: buf.contentParts.join(''),
            });
            artifactBuffers.delete(event.position);
          }
          break;
        }

        case 'done':
          doneUsage = event.usage;
          break;

        case 'error':
          // Error events are passed through; no further processing needed
          break;
      }
    }

    // 8. Use finalized artifacts
    const artifacts = finalizedArtifacts;

    // 9. On done: save assistant message
    if (doneUsage) {
      const assistantContent = contentParts.join('');
      const assistantId = uuidv4();
      const assistantCreatedAt = new Date().toISOString();
      const artifactsJson = JSON.stringify(artifacts).replace(/'/g, "''");
      const usageJson = JSON.stringify(doneUsage).replace(/'/g, "''");

      db.run(
        "INSERT INTO messages (id, session_id, role, content, artifacts, token_usage, created_at) VALUES ('" +
          assistantId + "', '" + sessionId + "', 'assistant', '" +
          assistantContent.replace(/'/g, "''") + "', '" + artifactsJson + "', '" +
          usageJson + "', '" + assistantCreatedAt + "')"
      );
    }

    // 10. Yield all events to the caller
    for (const event of events) {
      yield event;
    }
  }
}

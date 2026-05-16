import type { SSEEvent, ProjectFile, ArtifactData } from '@claude-web/shared';
import type { Database } from 'sql.js';
import type { AgentEngine } from '../agent/AgentEngine.js';
import type { ChatMessage } from '../providers/types.js';
import type { CompactionService } from './CompactionService.js';
import { v4 as uuidv4 } from 'uuid';
import { queryAll, queryOne, runQuery } from '../db/connection.js';

export class ChatService {
  constructor(
    private agentEngine: AgentEngine,
    private getDb: () => Database,
    private compactionService?: CompactionService
  ) {}

  async *send(
    sessionId: string,
    text: string,
    model: string,
    projectId?: string
  ): AsyncGenerator<SSEEvent> {
    if (!text || text.trim().length === 0) {
      throw new Error('Text cannot be empty');
    }

    const db = this.getDb();

    // Validate session exists
    const sessionRow = queryOne(db, 'SELECT id FROM sessions WHERE id = ?', [sessionId]);
    if (!sessionRow) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    // Save user message
    const userMessageId = uuidv4();
    const createdAt = new Date().toISOString();
    runQuery(
      db,
      'INSERT INTO messages (id, session_id, role, content, artifacts, token_usage, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userMessageId, sessionId, 'user', text, '[]', null, createdAt]
    );

    // Load conversation history
    const historyRows = queryAll(
      db,
      'SELECT role, content FROM messages WHERE session_id = ? ORDER BY created_at ASC',
      [sessionId]
    );
    const messages: ChatMessage[] = historyRows.map((row) => ({
      role: row[0] as ChatMessage['role'],
      content: row[1] as string,
    }));

    // Load project files if projectId is provided
    let projectFiles: ProjectFile[] | undefined;
    if (projectId) {
      const filesRows = queryAll(
        db,
        'SELECT id, project_id, filename, mime_type, content, size_bytes, created_at FROM project_files WHERE project_id = ?',
        [projectId]
      );
      if (filesRows.length > 0) {
        projectFiles = filesRows.map((row: any[]) => ({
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

    // Call AgentEngine.run()
    const stream = this.agentEngine.run(messages, { model }, projectFiles);

    // Track assistant message metadata while streaming events immediately
    const contentParts: string[] = [];
    const artifactBuffers = new Map<number, { lang: string; contentParts: string[] }>();
    const finalizedArtifacts: ArtifactData[] = [];
    let doneUsage: { input: number; output: number } | null = null;
    let hadDone = false;

    for await (const event of stream) {
      switch (event.type) {
        case 'text_delta':
          contentParts.push(event.content);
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
          hadDone = true;
          break;
      }

      // Yield each event immediately for true streaming
      yield event;
    }

    // Save assistant message after stream completes
    if (hadDone && doneUsage) {
      const assistantContent = contentParts.join('');
      const assistantId = uuidv4();
      const assistantCreatedAt = new Date().toISOString();
      const artifactsJson = JSON.stringify(finalizedArtifacts);
      const usageJson = JSON.stringify(doneUsage);

      runQuery(
        db,
        'INSERT INTO messages (id, session_id, role, content, artifacts, token_usage, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [assistantId, sessionId, 'assistant', assistantContent, artifactsJson, usageJson, assistantCreatedAt]
      );

      // Update session timestamp
      runQuery(
        db,
        'UPDATE sessions SET updated_at = ? WHERE id = ?',
        [assistantCreatedAt, sessionId]
      );

      // Trigger compaction if message count exceeds threshold
      if (this.compactionService) {
        try {
          await this.compactionService.compact(sessionId);
        } catch {
          // Compaction failure is non-fatal — the chat already succeeded
        }
      }
    }
  }
}

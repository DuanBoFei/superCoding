import type { Database } from 'sql.js';
import type { Session, Message, ArtifactData, TokenUsage } from '@claude-web/shared';
import { v4 as uuidv4 } from 'uuid';

/**
 * SessionService manages chat sessions: create, list, getById, delete.
 * Messages are loaded as part of getById (JOIN pattern).
 */
export class SessionService {
  constructor(private getDb: () => Database) {}

  create(projectId?: string): Session {
    const db = this.getDb();
    const id = uuidv4();
    const now = new Date().toISOString();

    const projectIdEscaped = projectId ? "'" + projectId.replace(/'/g, "''") + "'" : 'NULL';

    db.run(
      "INSERT INTO sessions (id, title, project_id, created_at, updated_at) VALUES ('" +
        id + "', 'New Chat', " + projectIdEscaped + ", '" + now + "', '" + now + "')"
    );

    return {
      id,
      title: 'New Chat',
      projectId: projectId ?? null,
      createdAt: now,
      updatedAt: now,
    };
  }

  list(): Session[] {
    const db = this.getDb();
    const result = db.exec(
      'SELECT id, title, project_id, created_at, updated_at FROM sessions ORDER BY updated_at DESC'
    );

    if (!result || result.length === 0) {
      return [];
    }

    return result[0].values.map((row: any[]) => ({
      id: row[0] as string,
      title: row[1] as string,
      projectId: (row[2] as string) ?? null,
      createdAt: row[3] as string,
      updatedAt: row[4] as string,
    }));
  }

  getById(id: string): Session & { messages: Message[] } {
    const db = this.getDb();

    // Fetch session
    const sessionResult = db.exec(
      "SELECT id, title, project_id, created_at, updated_at FROM sessions WHERE id = '" +
        id.replace(/'/g, "''") + "'"
    );

    if (!sessionResult || sessionResult.length === 0 || sessionResult[0].values.length === 0) {
      throw new Error(`Session not found: ${id}`);
    }

    const row = sessionResult[0].values[0];
    const session: Session = {
      id: row[0] as string,
      title: row[1] as string,
      projectId: (row[2] as string) ?? null,
      createdAt: row[3] as string,
      updatedAt: row[4] as string,
    };

    // Fetch messages
    const messagesResult = db.exec(
      "SELECT id, session_id, role, content, artifacts, token_usage, created_at FROM messages WHERE session_id = '" +
        id.replace(/'/g, "''") + "' ORDER BY created_at ASC"
    );

    const messages: Message[] = [];
    if (messagesResult && messagesResult.length > 0) {
      for (const msgRow of messagesResult[0].values) {
        messages.push({
          id: msgRow[0] as string,
          sessionId: msgRow[1] as string,
          role: msgRow[2] as Message['role'],
          content: msgRow[3] as string,
          artifacts: parseArtifacts(msgRow[4] as string),
          tokenUsage: parseTokenUsage(msgRow[5] as string | null),
          createdAt: msgRow[6] as string,
        });
      }
    }

    return { ...session, messages };
  }

  delete(id: string): void {
    const db = this.getDb();

    // Verify session exists first
    const check = db.exec(
      "SELECT id FROM sessions WHERE id = '" + id.replace(/'/g, "''") + "'"
    );

    if (!check || check.length === 0 || check[0].values.length === 0) {
      throw new Error(`Session not found: ${id}`);
    }

    db.run(
      "DELETE FROM sessions WHERE id = '" + id.replace(/'/g, "''") + "'"
    );
  }
}

function parseArtifacts(raw: string): ArtifactData[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw) as ArtifactData[];
  } catch {
    return [];
  }
}

function parseTokenUsage(raw: string | null): TokenUsage | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as TokenUsage;
  } catch {
    return null;
  }
}

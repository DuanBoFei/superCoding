import type { Database } from 'sql.js';
import type { Session, Message, ArtifactData, TokenUsage } from '@claude-web/shared';
import { v4 as uuidv4 } from 'uuid';
import { queryAll, queryOne, runQuery } from '../db/connection.js';

export class SessionService {
  constructor(private getDb: () => Database) {}

  create(projectId?: string): Session {
    const db = this.getDb();
    const id = uuidv4();
    const now = new Date().toISOString();

    runQuery(
      db,
      'INSERT INTO sessions (id, title, project_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [id, 'New Chat', projectId ?? null, now, now]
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
    const rows = queryAll(
      db,
      'SELECT id, title, project_id, created_at, updated_at FROM sessions ORDER BY updated_at DESC'
    );

    return rows.map((row: any[]) => ({
      id: row[0] as string,
      title: row[1] as string,
      projectId: (row[2] as string) ?? null,
      createdAt: row[3] as string,
      updatedAt: row[4] as string,
    }));
  }

  getById(id: string): Session & { messages: Message[] } {
    const db = this.getDb();

    const sessionRow = queryOne(
      db,
      'SELECT id, title, project_id, created_at, updated_at FROM sessions WHERE id = ?',
      [id]
    );

    if (!sessionRow) {
      throw new Error(`Session not found: ${id}`);
    }

    const session: Session = {
      id: sessionRow[0] as string,
      title: sessionRow[1] as string,
      projectId: (sessionRow[2] as string) ?? null,
      createdAt: sessionRow[3] as string,
      updatedAt: sessionRow[4] as string,
    };

    const msgRows = queryAll(
      db,
      'SELECT id, session_id, role, content, artifacts, token_usage, created_at FROM messages WHERE session_id = ? ORDER BY created_at ASC',
      [id]
    );

    const messages: Message[] = msgRows.map((msgRow: any[]) => ({
      id: msgRow[0] as string,
      sessionId: msgRow[1] as string,
      role: msgRow[2] as Message['role'],
      content: msgRow[3] as string,
      artifacts: parseArtifacts(msgRow[4] as string),
      tokenUsage: parseTokenUsage(msgRow[5] as string | null),
      createdAt: msgRow[6] as string,
    }));

    return { ...session, messages };
  }

  delete(id: string): void {
    const db = this.getDb();

    const exists = queryOne(db, 'SELECT id FROM sessions WHERE id = ?', [id]);
    if (!exists) {
      throw new Error(`Session not found: ${id}`);
    }

    runQuery(db, 'DELETE FROM sessions WHERE id = ?', [id]);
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

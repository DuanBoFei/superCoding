import { describe, test, expect, beforeAll, beforeEach } from 'vitest';
import initSqlJs, { Database } from 'sql.js';
import { runMigrations } from '../../db/schema.js';
import { SessionService } from '../SessionService.js';
import type { Session, Message } from '@claude-web/shared';

let SQL: any;

describe('SessionService', () => {
  let db: Database;
  let svc: SessionService;

  beforeAll(async () => {
    SQL = await initSqlJs();
  });

  beforeEach(() => {
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON');
    runMigrations(db);
    svc = new SessionService(() => db);
  });

  // ============================================================
  // create
  // ============================================================
  test('create returns session with default title', () => {
    const session = svc.create();

    expect(session.title).toBe('New Chat');
    expect(session.id).toBeTruthy();
    expect(session.projectId).toBeNull();
    expect(session.createdAt).toBeTruthy();
    expect(session.updatedAt).toBeTruthy();
  });

  test('create with projectId links session to project', () => {
    // Insert a project first (FK constraint)
    db.run("INSERT INTO projects (id, name) VALUES ('p-1', 'Test Project')");

    const session = svc.create('p-1');

    expect(session.projectId).toBe('p-1');
    expect(session.title).toBe('New Chat');
  });

  // ============================================================
  // list
  // ============================================================
  test('list returns sessions ordered by updated_at DESC', () => {
    const s1 = svc.create();
    const s2 = svc.create();
    const s3 = svc.create();

    const list = svc.list();

    expect(list).toHaveLength(3);
    // All sessions present in result
    const ids = list.map((s) => s.id);
    expect(ids).toContain(s1.id);
    expect(ids).toContain(s2.id);
    expect(ids).toContain(s3.id);
    // Verify DESC ordering: timestamps should be non-increasing
    for (let i = 0; i < list.length - 1; i++) {
      expect(list[i].updatedAt >= list[i + 1].updatedAt).toBe(true);
    }
  });

  test('list returns empty array when no sessions exist', () => {
    const list = svc.list();
    expect(list).toEqual([]);
  });

  // ============================================================
  // getById
  // ============================================================
  test('getById returns session with messages', () => {
    const s = svc.create();

    // Insert messages
    db.run(
      "INSERT INTO messages (id, session_id, role, content, artifacts, token_usage) VALUES " +
      "('msg-1', '" + s.id + "', 'user', 'Hello', '[]', NULL)"
    );
    db.run(
      "INSERT INTO messages (id, session_id, role, content, artifacts, token_usage) VALUES " +
      "('msg-2', '" + s.id + "', 'assistant', 'Hi there!', '[{\"lang\":\"ts\",\"content\":\"const x=1;\"}]', '{\"input\":10,\"output\":5}')"
    );

    const result = svc.getById(s.id);

    expect(result.id).toBe(s.id);
    expect(result.title).toBe('New Chat');
    expect(result.messages).toHaveLength(2);

    expect(result.messages[0].id).toBe('msg-1');
    expect(result.messages[0].role).toBe('user');
    expect(result.messages[0].content).toBe('Hello');
    expect(result.messages[0].artifacts).toEqual([]);
    expect(result.messages[0].tokenUsage).toBeNull();

    expect(result.messages[1].id).toBe('msg-2');
    expect(result.messages[1].role).toBe('assistant');
    expect(result.messages[1].content).toBe('Hi there!');
    expect(result.messages[1].artifacts).toEqual([{ lang: 'ts', content: 'const x=1;' }]);
    expect(result.messages[1].tokenUsage).toEqual({ input: 10, output: 5 });
  });

  test('getById returns session with empty messages array when no messages', () => {
    const s = svc.create();

    const result = svc.getById(s.id);

    expect(result.id).toBe(s.id);
    expect(result.messages).toEqual([]);
  });

  test('getById throws for unknown id', () => {
    expect(() => svc.getById('nonexistent')).toThrow('Session not found');
  });

  // ============================================================
  // delete
  // ============================================================
  test('delete removes session', () => {
    const s = svc.create();
    svc.delete(s.id);

    expect(() => svc.getById(s.id)).toThrow('Session not found');
  });

  test('delete cascades to messages', () => {
    const s = svc.create();

    // Insert messages linked to this session
    db.run(
      "INSERT INTO messages (id, session_id, role, content, artifacts, token_usage) VALUES " +
      "('msg-1', '" + s.id + "', 'user', 'Hello', '[]', NULL)"
    );

    svc.delete(s.id);

    // Messages should be gone (CASCADE)
    const msgResult = db.exec(
      "SELECT id FROM messages WHERE session_id = '" + s.id + "'"
    );
    expect(msgResult.length).toBe(0);
  });

  test('delete throws for unknown id', () => {
    expect(() => svc.delete('nonexistent')).toThrow('Session not found');
  });
});

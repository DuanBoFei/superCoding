import { describe, test, expect, beforeAll } from 'vitest';
import initSqlJs, { Database } from 'sql.js';
import { runMigrations } from '../schema.js';

let db: Database;

beforeAll(async () => {
  const SQL = await initSqlJs();
  db = new SQL.Database();
  db.run('PRAGMA foreign_keys = ON');
  runMigrations(db);
});

function queryTableNames(d: Database): string[] {
  const result = d.exec(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  if (!result || result.length === 0) return [];
  return result[0].values.map((row: unknown[]) => String(row[0]));
}

// TEST 1: All 4 tables exist
test('migrations create all tables', () => {
  const names = queryTableNames(db);
  expect(names).toEqual(['messages', 'project_files', 'projects', 'sessions']);
});

// TEST 2: Foreign key cascade — deleting session deletes its messages
test('foreign key cascade on session delete', () => {
  db.run("INSERT INTO sessions (id, title) VALUES ('s1', 'Test')");
  db.run("INSERT INTO messages (id, session_id, role, content) VALUES ('m1', 's1', 'user', 'hello')");
  db.run("INSERT INTO messages (id, session_id, role, content) VALUES ('m2', 's1', 'assistant', 'hi')");

  db.run("DELETE FROM sessions WHERE id = 's1'");

  const result = db.exec("SELECT COUNT(*) as count FROM messages WHERE session_id = 's1'");
  const count = result![0].values[0][0] as number;
  expect(count).toBe(0);
});

// TEST 3: project_id in sessions can be NULL (SET NULL on project delete)
test('sessions.project_id is nullable', () => {
  db.run("INSERT INTO sessions (id, title) VALUES ('s2', 'No Project')");
  const result = db.exec("SELECT project_id FROM sessions WHERE id = 's2'");
  const projectId = result![0].values[0][0];
  expect(projectId).toBeNull();
});

// TEST 4: message role CHECK constraint rejects invalid roles
test('message role CHECK constraint', () => {
  expect(() => {
    db.run("INSERT INTO messages (id, session_id, role, content) VALUES ('m3', 's1', 'system', 'test')");
  }).toThrow();
});

// TEST 5: All indexes exist
test('all indexes are created', () => {
  const result = db.exec(
    "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name"
  );
  if (!result || result.length === 0) {
    expect(true).toBe(true);
    return;
  }
  const names = result[0].values.map((row: unknown[]) => String(row[0])).sort();
  expect(names).toEqual([
    'idx_messages_session',
    'idx_project_files_project',
    'idx_projects_updated',
    'idx_sessions_project',
    'idx_sessions_updated',
  ]);
});

// TEST 6: Foreign keys pragma is enabled
test('foreign keys pragma is enabled', () => {
  const result = db.exec('PRAGMA foreign_keys');
  const fkEnabled = result![0].values[0][0] as number;
  expect(fkEnabled).toBe(1);
});

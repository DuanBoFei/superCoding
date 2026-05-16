import { describe, test, expect, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import initSqlJs, { Database } from 'sql.js';
import { createApp } from '../app.js';
import { runMigrations } from '../db/schema.js';

let SQL: any;

describe('Session Routes', () => {
  let db: Database;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    SQL = await initSqlJs();
  });

  beforeEach(() => {
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON');
    runMigrations(db);
    app = createApp(() => db);
  });

  function insertProject(id: string, name: string = 'Test Project') {
    db.run("INSERT INTO projects (id, name) VALUES ('" + id + "', '" + name + "')");
  }

  // ============================================================
  // POST /api/sessions
  // ============================================================
  test('POST /api/sessions creates session', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .send({})
      .expect('Content-Type', /json/)
      .expect(201);

    expect(res.body.data.title).toBe('New Chat');
    expect(res.body.data.id).toBeTruthy();
    expect(res.body.data.projectId).toBeNull();
  });

  test('POST /api/sessions with projectId links session', async () => {
    insertProject('p-1');

    const res = await request(app)
      .post('/api/sessions')
      .send({ projectId: 'p-1' })
      .expect(201);

    expect(res.body.data.projectId).toBe('p-1');
  });

  // ============================================================
  // GET /api/sessions
  // ============================================================
  test('GET /api/sessions returns list', async () => {
    // Create two sessions first
    await request(app).post('/api/sessions').send({});
    await request(app).post('/api/sessions').send({});

    const res = await request(app)
      .get('/api/sessions')
      .expect('Content-Type', /json/)
      .expect(200);

    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0]).toHaveProperty('id');
    expect(res.body.data[0]).toHaveProperty('title');
    expect(res.body.data[0]).toHaveProperty('projectId');
  });

  test('GET /api/sessions returns empty array when no sessions', async () => {
    const res = await request(app)
      .get('/api/sessions')
      .expect(200);

    expect(res.body.data).toEqual([]);
  });

  // ============================================================
  // GET /api/sessions/:id
  // ============================================================
  test('GET /api/sessions/:id returns session with messages', async () => {
    // Create session
    const createRes = await request(app)
      .post('/api/sessions')
      .send({});
    const sessionId = createRes.body.data.id;

    // Insert messages via DB directly
    db.run(
      "INSERT INTO messages (id, session_id, role, content, artifacts, token_usage) VALUES " +
      "('msg-1', '" + sessionId + "', 'user', 'Hello', '[]', NULL)"
    );
    db.run(
      "INSERT INTO messages (id, session_id, role, content, artifacts, token_usage) VALUES " +
      "('msg-2', '" + sessionId + "', 'assistant', 'Hi!', '[]', '{\"input\":5,\"output\":3}')"
    );

    const res = await request(app)
      .get('/api/sessions/' + sessionId)
      .expect('Content-Type', /json/)
      .expect(200);

    expect(res.body.data.id).toBe(sessionId);
    expect(res.body.data.messages).toHaveLength(2);
    expect(res.body.data.messages[0].id).toBe('msg-1');
    expect(res.body.data.messages[1].id).toBe('msg-2');
  });

  test('GET /api/sessions/:id returns 404 for unknown', async () => {
    const res = await request(app)
      .get('/api/sessions/nonexistent-id')
      .expect('Content-Type', /json/)
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });

  // ============================================================
  // DELETE /api/sessions/:id
  // ============================================================
  test('DELETE /api/sessions/:id returns 204', async () => {
    const createRes = await request(app)
      .post('/api/sessions')
      .send({});
    const sessionId = createRes.body.data.id;

    await request(app)
      .delete('/api/sessions/' + sessionId)
      .expect(204);

    // Verify it's actually deleted
    await request(app)
      .get('/api/sessions/' + sessionId)
      .expect(404);
  });

  test('DELETE /api/sessions/:id returns 404 for unknown', async () => {
    const res = await request(app)
      .delete('/api/sessions/nonexistent-id')
      .expect('Content-Type', /json/)
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });
});

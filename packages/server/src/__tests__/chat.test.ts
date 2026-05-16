import { describe, test, expect, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import initSqlJs, { Database } from 'sql.js';
import { createApp } from '../app.js';
import { runMigrations } from '../db/schema.js';
import { ChatService } from '../services/ChatService.js';
import type { SSEEvent } from '@claude-web/shared';

/**
 * Helper: parse SSE body into an array of SSE events.
 * The SSE format is: "data: <json>\n\n"
 */
function parseSSEBody(body: string): SSEEvent[] {
  const events: SSEEvent[] = [];
  // Split on double newlines (SSE event boundary)
  const chunks = body.split('\n\n');
  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    // Each chunk starts with "data: "
    if (trimmed.startsWith('data: ')) {
      const json = trimmed.slice(6); // Remove "data: " prefix
      try {
        events.push(JSON.parse(json));
      } catch {
        // Ignore malformed JSON (e.g., incomplete chunks)
      }
    }
  }
  return events;
}

/**
 * Helper: create a mock ChatService that yields the given events.
 * Returns a factory compatible with app.locals.createChatService.
 */
function createMockChatServiceFactory(events: SSEEvent[]) {
  return (getDb: () => Database): ChatService => {
    const mockEngine = {
      run: async function* () {
        for (const event of events) {
          yield event;
        }
      },
    };
    return new ChatService(mockEngine as any, getDb);
  };
}

describe('Chat Routes', () => {
  let SQL: any;
  let db: Database;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    SQL = await initSqlJs();
  });

  beforeEach(() => {
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON');
    runMigrations(db);

    // Insert a project
    db.run("INSERT INTO projects (id, name) VALUES ('p1', 'Test Project')");

    // Insert a session
    db.run("INSERT INTO sessions (id, title) VALUES ('s1', 'Test Chat')");

    app = createApp(() => db);
  });

  // ============================================================
  // Test 1: 400 when text is empty string
  // ============================================================
  test('POST /api/chat/:sessionId returns 400 when text is empty', async () => {
    const res = await request(app)
      .post('/api/chat/s1')
      .send({ text: '', model: 'claude-sonnet-4-6' });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).toMatch(/text/i);
  });

  // ============================================================
  // Test 2: 400 when text is missing
  // ============================================================
  test('POST /api/chat/:sessionId returns 400 when text is missing', async () => {
    const res = await request(app)
      .post('/api/chat/s1')
      .send({ model: 'claude-sonnet-4-6' });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).toMatch(/required/i);
  });

  // ============================================================
  // Test 3: 400 when model is empty string
  // ============================================================
  test('POST /api/chat/:sessionId returns 400 when model is empty', async () => {
    const res = await request(app)
      .post('/api/chat/s1')
      .send({ text: 'hello', model: '' });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).toMatch(/model/i);
  });

  // ============================================================
  // Test 4: 400 when model is missing
  // ============================================================
  test('POST /api/chat/:sessionId returns 400 when model is missing', async () => {
    const res = await request(app)
      .post('/api/chat/s1')
      .send({ text: 'hello' });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).toMatch(/required/i);
  });

  // ============================================================
  // Test 5: text only whitespace returns 400
  // ============================================================
  test('POST /api/chat/:sessionId returns 400 when text is only whitespace', async () => {
    const res = await request(app)
      .post('/api/chat/s1')
      .send({ text: '   ', model: 'claude-sonnet-4-6' });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).toMatch(/text/i);
  });

  // ============================================================
  // Test 6: 404 when session does not exist
  // ============================================================
  test('POST /api/chat/:sessionId returns 404 for unknown session', async () => {
    // Inject mock ChatService to avoid real LLM provider construction.
    // The mock doesn't need events — ChatService.send() validates the session
    // via DB query before ever calling AgentEngine.
    app.locals.createChatService = createMockChatServiceFactory([]);

    const res = await request(app)
      .post('/api/chat/nonexistent')
      .send({ text: 'hello', model: 'mock-model' });

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).toMatch(/session/i);
  });

  // ============================================================
  // Test 7: 200 with text/event-stream content-type
  // ============================================================
  test('POST /api/chat returns text/event-stream content-type', async () => {
    // Inject mock ChatService to avoid real LLM calls
    app.locals.createChatService = createMockChatServiceFactory([
      { type: 'text_delta', content: 'Hello from mock' },
      { type: 'done', usage: { input: 5, output: 3 } },
    ]);

    const res = await request(app)
      .post('/api/chat/s1')
      .send({ text: 'hello', model: 'mock-model' });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
  });

  // ============================================================
  // Test 8: SSE event format — each event is "data: <json>\n\n"
  // ============================================================
  test('POST /api/chat SSE events have correct format', async () => {
    app.locals.createChatService = createMockChatServiceFactory([
      { type: 'text_delta', content: 'Hello' },
      { type: 'text_delta', content: ' World' },
      { type: 'done', usage: { input: 10, output: 5 } },
    ]);

    const res = await request(app)
      .post('/api/chat/s1')
      .send({ text: 'hello', model: 'mock-model' });

    expect(res.status).toBe(200);

    // Parse the SSE body
    const events = parseSSEBody(res.text);
    expect(events.length).toBe(3);

    // Verify first event is text_delta
    expect(events[0].type).toBe('text_delta');
    expect((events[0] as any).content).toBe('Hello');

    // Verify second event is text_delta
    expect(events[1].type).toBe('text_delta');
    expect((events[1] as any).content).toBe(' World');

    // Verify last event is done with usage
    expect(events[2].type).toBe('done');
    expect((events[2] as any).usage).toEqual({ input: 10, output: 5 });
  });

  // ============================================================
  // Test 9: Artifact events in SSE format
  // ============================================================
  test('POST /api/chat SSE includes artifact_start and artifact_end events', async () => {
    app.locals.createChatService = createMockChatServiceFactory([
      { type: 'text_delta', content: 'Here is code: ' },
      { type: 'artifact_start', lang: 'typescript', position: 0 },
      { type: 'text_delta', content: 'const x = 1;' },
      { type: 'artifact_end', lang: 'typescript', position: 0 },
      { type: 'done', usage: { input: 20, output: 15 } },
    ]);

    const res = await request(app)
      .post('/api/chat/s1')
      .send({ text: 'write code', model: 'mock-model' });

    expect(res.status).toBe(200);

    const events = parseSSEBody(res.text);
    expect(events.length).toBe(5);

    const artifactStart = events[1];
    expect(artifactStart.type).toBe('artifact_start');
    expect((artifactStart as any).lang).toBe('typescript');
    expect((artifactStart as any).position).toBe(0);

    const artifactEnd = events[3];
    expect(artifactEnd.type).toBe('artifact_end');
    expect((artifactEnd as any).lang).toBe('typescript');
    expect((artifactEnd as any).position).toBe(0);
  });

  // ============================================================
  // Test 10: Error event when ChatService throws before streaming
  // (session not found → ChatService throws → 404 JSON)
  // ============================================================
  test('POST /api/chat returns JSON error for unknown session (no streaming)', async () => {
    // Inject mock ChatService — the error comes from ChatService.send() validation,
    // which checks session existence before yielding any events.
    app.locals.createChatService = createMockChatServiceFactory([]);

    const res = await request(app)
      .post('/api/chat/unknown-session')
      .send({ text: 'hello', model: 'mock-model' });

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('json');
    expect(res.body).toHaveProperty('error');
  });
});

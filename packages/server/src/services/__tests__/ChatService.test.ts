import { describe, test, expect, beforeAll, vi } from 'vitest';
import initSqlJs, { Database } from 'sql.js';
import { runMigrations } from '../../db/schema.js';
import { ChatService } from '../ChatService.js';
import type { SSEEvent, ProjectFile } from '@claude-web/shared';
import type { ChatMessage, ChatOptions } from '../../providers/types.js';

// Helper to collect all events from generator
async function collect(generator: AsyncGenerator<SSEEvent>): Promise<SSEEvent[]> {
  const events: SSEEvent[] = [];
  for await (const e of generator) {
    events.push(e);
  }
  return events;
}

// Mock AgentEngine factory
function createMockAgentEngine(responseEvents: SSEEvent[]) {
  return {
    run: vi.fn().mockImplementation(
      async function* (_messages: ChatMessage[], _options: ChatOptions, _projectFiles?: ProjectFile[]): AsyncGenerator<SSEEvent> {
        for (const event of responseEvents) {
          yield event;
        }
      }
    ),
  };
}

describe('ChatService', () => {
  let db: Database;
  let chatService: ChatService;
  const sessionId = 'test-session-1';
  const projectId = 'test-project-1';

  beforeAll(async () => {
    const SQL = await initSqlJs();
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON');
    runMigrations(db);

    // Create a project first (sessions.project_id references projects.id)
    db.run("INSERT INTO projects (id, name) VALUES ('" + projectId + "', 'Test Project')");

    // Create test session
    db.run("INSERT INTO sessions (id, title, project_id) VALUES ('" + sessionId + "', 'Test Session', '" + projectId + "')");

    // Create test project files
    db.run("INSERT INTO project_files (id, project_id, filename, mime_type, content, size_bytes) VALUES ('pf1', '" + projectId + "', 'main.ts', 'text/typescript', 'const x = 1;', 14)");
    db.run("INSERT INTO project_files (id, project_id, filename, mime_type, content, size_bytes) VALUES ('pf2', '" + projectId + "', 'utils.ts', 'text/typescript', 'export const y = 2;', 19)");
  });

  // ============================================================
  // Test 1: ChatService.send saves user message before streaming
  // ============================================================
  test('ChatService.send saves user message before streaming', async () => {
    const mockEngine = createMockAgentEngine([
      { type: 'text_delta', content: 'Response' },
      { type: 'done', usage: { input: 10, output: 5 } },
    ]);

    chatService = new ChatService(mockEngine as any, () => db);

    await collect(
      chatService.send(sessionId, 'Hello world', 'claude-sonnet-4-6')
    );

    // Verify user message was saved before streaming
    const result = db.exec(
      "SELECT id, session_id, role, content, artifacts, token_usage FROM messages WHERE session_id = '" + sessionId + "' AND role = 'user' ORDER BY created_at"
    );

    expect(result.length).toBeGreaterThan(0);
    const userRows = result[0].values;
    expect(userRows.length).toBeGreaterThanOrEqual(1);

    const userMsg = userRows[0];
    expect(userMsg[1]).toBe(sessionId);   // session_id
    expect(userMsg[2]).toBe('user');      // role
    expect(userMsg[3]).toBe('Hello world'); // content
    expect(userMsg[4]).toBe('[]');        // artifacts = empty array JSON
  });

  // ============================================================
  // Test 2: ChatService.send saves assistant message after done event
  // ============================================================
  test('ChatService.send saves assistant message after done event', async () => {
    // Clear messages from previous test
    db.run("DELETE FROM messages");

    const mockEngine = createMockAgentEngine([
      { type: 'text_delta', content: 'Hello ' },
      { type: 'text_delta', content: 'World!' },
      { type: 'done', usage: { input: 100, output: 50 } },
    ]);

    chatService = new ChatService(mockEngine as any, () => db);

    await collect(
      chatService.send(sessionId, 'Test message', 'claude-sonnet-4-6')
    );

    // Verify assistant message exists in DB
    const result = db.exec(
      "SELECT role, content, artifacts, token_usage FROM messages WHERE session_id = '" + sessionId + "' AND role = 'assistant' ORDER BY created_at"
    );

    expect(result.length).toBeGreaterThan(0);
    const assistantRows = result[0].values;
    expect(assistantRows.length).toBeGreaterThanOrEqual(1);

    const assistantMsg = assistantRows[0];
    expect(assistantMsg[0]).toBe('assistant');
    expect(assistantMsg[1]).toBe('Hello World!'); // concatenated text_delta content

    // Verify artifacts JSON is valid
    const artifacts = JSON.parse(assistantMsg[2] as string);
    expect(Array.isArray(artifacts)).toBe(true);

    // Verify token usage is persisted
    const usage = JSON.parse(assistantMsg[3] as string);
    expect(usage).toEqual({ input: 100, output: 50 });
  });

  // ============================================================
  // Test 3: ChatService.send throws for unknown session
  // ============================================================
  test('ChatService.send throws for unknown session', async () => {
    const mockEngine = createMockAgentEngine([
      { type: 'done', usage: { input: 0, output: 0 } },
    ]);

    chatService = new ChatService(mockEngine as any, () => db);

    await expect(async () => {
      await collect(
        chatService.send('non-existent-session', 'test', 'claude-sonnet-4-6')
      );
    }).rejects.toThrow(/session/i);
  });

  // ============================================================
  // Test 4: ChatService.send throws for empty text
  // ============================================================
  test('ChatService.send throws for empty text', async () => {
    const mockEngine = createMockAgentEngine([]);
    chatService = new ChatService(mockEngine as any, () => db);

    await expect(async () => {
      await collect(
        chatService.send(sessionId, '', 'claude-sonnet-4-6')
      );
    }).rejects.toThrow(/text|empty/i);
  });

  // ============================================================
  // Test 5: ChatService.send loads project files when projectId is set
  // ============================================================
  test('ChatService.send passes project files to AgentEngine when projectId set', async () => {
    db.run("DELETE FROM messages");

    const mockEngine = createMockAgentEngine([
      { type: 'text_delta', content: 'Analyzing project...' },
      { type: 'done', usage: { input: 50, output: 20 } },
    ]);

    chatService = new ChatService(mockEngine as any, () => db);

    await collect(
      chatService.send(sessionId, 'Analyze my project', 'claude-sonnet-4-6', projectId)
    );

    // Verify AgentEngine.run was called with project files
    expect(mockEngine.run).toHaveBeenCalled();

    const callArgs = (mockEngine.run as any).mock.calls[0];
    const projectFiles = callArgs[2];

    expect(projectFiles).toBeDefined();
    expect(Array.isArray(projectFiles)).toBe(true);
    expect(projectFiles.length).toBe(2);

    // Verify project file structure matches DB data
    const mainFile = projectFiles.find((f: ProjectFile) => f.filename === 'main.ts');
    expect(mainFile).toBeDefined();
    expect(mainFile.content).toBe('const x = 1;');
    expect(mainFile.mimeType).toBe('text/typescript');

    const utilsFile = projectFiles.find((f: ProjectFile) => f.filename === 'utils.ts');
    expect(utilsFile).toBeDefined();
    expect(utilsFile.content).toBe('export const y = 2;');
  });

  // ============================================================
  // Test 6: ChatService.send extracts artifacts from SSE events
  // ============================================================
  test('ChatService.send extracts and persists artifacts from SSE events', async () => {
    db.run("DELETE FROM messages");

    const mockEngine = createMockAgentEngine([
      { type: 'text_delta', content: 'Sure, here is the code: ' },
      { type: 'artifact_start', lang: 'typescript', position: 0 },
      { type: 'text_delta', content: 'function hello() {\n  return "hi";\n}' },
      { type: 'artifact_end', lang: 'typescript', position: 0 },
      { type: 'text_delta', content: ' And here is Python: ' },
      { type: 'artifact_start', lang: 'python', position: 1 },
      { type: 'text_delta', content: 'def hello():\n  return "hi"' },
      { type: 'artifact_end', lang: 'python', position: 1 },
      { type: 'done', usage: { input: 30, output: 40 } },
    ]);

    chatService = new ChatService(mockEngine as any, () => db);

    await collect(
      chatService.send(sessionId, 'Write some code', 'claude-sonnet-4-6')
    );

    // Verify assistant message has artifacts
    const result = db.exec(
      "SELECT artifacts, content FROM messages WHERE session_id = '" + sessionId + "' AND role = 'assistant' ORDER BY created_at DESC"
    );

    expect(result.length).toBeGreaterThan(0);
    const row = result[0].values[0];
    const artifacts = JSON.parse(row[0] as string);

    expect(artifacts.length).toBe(2);
    expect(artifacts[0]).toEqual({ lang: 'typescript', content: 'function hello() {\n  return "hi";\n}' });
    expect(artifacts[1]).toEqual({ lang: 'python', content: 'def hello():\n  return "hi"' });
  });
});

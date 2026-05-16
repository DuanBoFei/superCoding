import { describe, test, expect, beforeAll, beforeEach, vi } from 'vitest';
import initSqlJs, { Database } from 'sql.js';
import { runMigrations } from '../../db/schema.js';
import { CompactionService, FixedCountCompaction, type CompactionStrategy } from '../CompactionService.js';
import type { AgentEngine } from '../../agent/AgentEngine.js';
import type { ChatMessage, ChatOptions } from '../../providers/types.js';
import type { SSEEvent } from '@claude-web/shared';
import { v4 as uuidv4 } from 'uuid';

// ============================================================
// Helpers
// ============================================================

function createMessage(
  db: Database,
  sessionId: string,
  role: 'user' | 'assistant',
  content: string,
  createdAt: string,
  id?: string
): string {
  const msgId = id ?? uuidv4();
  db.run(
    "INSERT INTO messages (id, session_id, role, content, artifacts, token_usage, created_at) VALUES ('" +
      msgId + "', '" + sessionId + "', '" + role + "', '" +
      content.replace(/'/g, "''") + "', '[]', NULL, '" + createdAt + "')"
  );
  return msgId;
}

function countMessages(db: Database, sessionId: string): number {
  const result = db.exec(
    "SELECT COUNT(*) as cnt FROM messages WHERE session_id = '" + sessionId + "'"
  );
  if (!result || result.length === 0) return 0;
  return result[0].values[0][0] as number;
}

function getMessageIds(db: Database, sessionId: string): string[] {
  const result = db.exec(
    "SELECT id FROM messages WHERE session_id = '" + sessionId + "' ORDER BY created_at ASC"
  );
  if (!result || result.length === 0) return [];
  return result[0].values.map((row: any[]) => row[0] as string);
}

function getMessageByRole(db: Database, sessionId: string, role: string): any[] {
  const result = db.exec(
    "SELECT id, session_id, role, content, artifacts, token_usage, created_at FROM messages WHERE session_id = '" +
      sessionId + "' AND role = '" + role + "' ORDER BY created_at ASC"
  );
  if (!result || result.length === 0) return [];
  return result[0].values;
}

// ============================================================
// Mock AgentEngine
// ============================================================

function createMockAgentEngine(summaryText?: string): AgentEngine {
  const text = summaryText ?? '对话摘要：用户讨论了编码问题并获得了帮助。';
  return {
    async *run(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<SSEEvent> {
      yield { type: 'text_delta', content: text };
      yield { type: 'done', usage: { input: 100, output: 20 } };
    },
  } as unknown as AgentEngine;
}

// ============================================================
// Tests
// ============================================================

let SQL: any;

describe('CompactionService', () => {
  let db: Database;
  let mockEngine: AgentEngine;
  let service: CompactionService;

  beforeAll(async () => {
    SQL = await initSqlJs();
  });

  beforeEach(() => {
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON');
    runMigrations(db);

    // Create a session for tests
    db.run("INSERT INTO sessions (id, title) VALUES ('s1', 'Test Session')");

    mockEngine = createMockAgentEngine();
    service = new CompactionService(mockEngine, () => db);
  });

  // ============================================================
  // shouldCompact
  // ============================================================
  test('shouldCompact returns false when below threshold (30 messages)', () => {
    // Create session with 30 messages
    for (let i = 0; i < 30; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Message ' + i, ts, 'msg-' + i);
    }

    expect(service.shouldCompact('s1')).toBe(false);
  });

  test('shouldCompact returns true when above threshold (51 messages)', () => {
    // Create session with 51 messages
    for (let i = 0; i < 51; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Message ' + i, ts, 'msg-' + i);
    }

    expect(service.shouldCompact('s1')).toBe(true);
  });

  test('shouldCompact returns false at exact threshold (50 messages)', () => {
    // Create session with exactly 50 messages (threshold = 50)
    for (let i = 0; i < 50; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Message ' + i, ts, 'msg-' + i);
    }

    expect(service.shouldCompact('s1')).toBe(false);
  });

  test('shouldCompact returns false for empty session', () => {
    expect(service.shouldCompact('s1')).toBe(false);
  });

  // ============================================================
  // compact
  // ============================================================
  test('compact replaces oldest messages with summary, keeps recent ones', async () => {
    // Create 51 messages with deterministic timestamps
    const messageIds: string[] = [];
    for (let i = 0; i < 51; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      const id = 'msg-' + String(i).padStart(2, '0');
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Message ' + i, ts, id);
      messageIds.push(id);
    }

    expect(countMessages(db, 's1')).toBe(51);

    await service.compact('s1');

    // After compaction: 1 (summary) + 20 (keepCount recent) = 21 messages
    expect(countMessages(db, 's1')).toBe(21);

    // Verify oldest 31 IDs are gone (51 - 20 keepCount = 31 deleted)
    // Message indices 0-30 are deleted
    // When a row doesn't exist, db.exec() returns [] (empty array, no result set)
    for (let i = 0; i <= 30; i++) {
      const check = db.exec("SELECT id FROM messages WHERE id = '" + messageIds[i] + "'");
      expect(check.length).toBe(0);
    }

    // Verify newest 20 IDs are still present
    for (let i = 31; i < 51; i++) {
      const check = db.exec("SELECT id FROM messages WHERE id = '" + messageIds[i] + "'");
      expect(check[0].values.length).toBe(1);
    }

    // Verify summary message exists
    const assistantMsgs = getMessageByRole(db, 's1', 'assistant');
    // We should have summary + 10 assistant messages from the original 51 (every other msg)
    // After compaction: 20 recent remain, 10 of which are assistant, + 1 summary = 11 assistant total
    expect(assistantMsgs.length).toBe(11);

    // The summary message should have the mock summary text
    const summaryMsg = assistantMsgs.find((row: any[]) => row[3] === '对话摘要：用户讨论了编码问题并获得了帮助。');
    expect(summaryMsg).toBeTruthy();
    expect(summaryMsg[4]).toBe('[]'); // artifacts
    expect(summaryMsg[5]).toBeNull(); // token_usage
  });

  test('compact does nothing when under threshold', async () => {
    // Create 30 messages (below threshold of 50)
    for (let i = 0; i < 30; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Message ' + i, ts, 'msg-' + i);
    }

    const before = countMessages(db, 's1');
    expect(before).toBe(30);

    await service.compact('s1');

    // Should be a no-op — same count, same messages
    expect(countMessages(db, 's1')).toBe(before);

    // Verify all original messages are still present
    const ids = getMessageIds(db, 's1');
    expect(ids).toHaveLength(30);
    for (let i = 0; i < 30; i++) {
      expect(ids[i]).toBe('msg-' + i);
    }
  });

  test('compact does nothing at exact threshold (50 messages)', async () => {
    // Create exactly 50 messages (threshold)
    for (let i = 0; i < 50; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Message ' + i, ts, 'msg-' + i);
    }

    await service.compact('s1');

    // shouldCompact returns false at threshold, so compact is a no-op
    expect(countMessages(db, 's1')).toBe(50);
  });

  test('compact summary message has role assistant and proper attributes', async () => {
    // Create 51 messages
    for (let i = 0; i < 51; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', 'user', 'User message ' + i, ts, 'msg-' + i);
    }

    await service.compact('s1');

    // There should be exactly 1 summary message (role='assistant' with summary text)
    const allMessages = db.exec(
      "SELECT id, role, content, artifacts, token_usage FROM messages WHERE session_id = 's1' ORDER BY created_at ASC"
    );
    const rows = allMessages[0].values;

    // 21 messages total
    expect(rows.length).toBe(21);

    // Find the summary message by its content (it has the current timestamp so it's last)
    const summaryRow = rows.find((row: any[]) =>
      row[2] === '对话摘要：用户讨论了编码问题并获得了帮助。'
    );
    expect(summaryRow).toBeTruthy();
    expect(summaryRow[1]).toBe('assistant');
    expect(summaryRow[2]).toBe('对话摘要：用户讨论了编码问题并获得了帮助。');
    expect(summaryRow[3]).toBe('[]');
    expect(summaryRow[4]).toBeNull();
  });

  test('CompactStrategy can be swapped via constructor', async () => {
    // Custom strategy with low threshold
    const customStrategy: CompactionStrategy = {
      threshold: 5,
      compactCount: 3,
      keepCount: 2,
      buildSummarizationPrompt(messages: Array<{ role: string; content: string }>): string {
        return '请总结以下对话的关键内容和结论：\n' +
          messages.map(m => m.role + ': ' + m.content).join('\n');
      },
    };

    const customService = new CompactionService(mockEngine, () => db, customStrategy);

    // With threshold=5, shouldCompact should return true at 6 messages
    for (let i = 0; i < 6; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Msg ' + i, ts, 'custom-msg-' + i);
    }

    expect(customService.shouldCompact('s1')).toBe(true);

    // shouldCompact at threshold 5 should return false
    const db2 = new SQL.Database();
    db2.run('PRAGMA foreign_keys = ON');
    runMigrations(db2);
    db2.run("INSERT INTO sessions (id, title) VALUES ('s2', 'Session 2')");
    for (let i = 0; i < 5; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db2, 's2', 'user', 'Msg ' + i, ts, 'db2-msg-' + i);
    }

    const customService2 = new CompactionService(mockEngine, () => db2, customStrategy);
    expect(customService2.shouldCompact('s2')).toBe(false);
  });

  test('custom strategy compact uses custom keepCount', async () => {
    const customStrategy: CompactionStrategy = {
      threshold: 5,
      compactCount: 3,
      keepCount: 2,
      buildSummarizationPrompt(messages: Array<{ role: string; content: string }>): string {
        return '请总结以下对话的关键内容和结论：\n' +
          messages.map(m => m.role + ': ' + m.content).join('\n');
      },
    };

    const customService = new CompactionService(mockEngine, () => db, customStrategy);

    // Create 7 messages (above threshold of 5)
    for (let i = 0; i < 7; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Msg ' + i, ts, 'custom2-msg-' + i);
    }

    expect(countMessages(db, 's1')).toBe(7);

    await customService.compact('s1');

    // After compaction: 1 summary + keepCount (2) = 3 messages
    expect(countMessages(db, 's1')).toBe(3);

    // Verify oldest IDs are gone (7 - 2 = 5 deleted)
    for (let i = 0; i < 5; i++) {
      const check = db.exec("SELECT id FROM messages WHERE id = 'custom2-msg-" + i + "'");
      expect(check.length).toBe(0);
    }

    // Verify newest 2 IDs remain
    for (let i = 5; i < 7; i++) {
      const check = db.exec("SELECT id FROM messages WHERE id = 'custom2-msg-" + i + "'");
      expect(check[0].values.length).toBe(1);
    }

    // Verify summary message exists with role='assistant'
    const summaryCheck = db.exec(
      "SELECT id, role, content FROM messages WHERE session_id = 's1' AND role = 'assistant' AND content = '对话摘要：用户讨论了编码问题并获得了帮助。'"
    );
    expect(summaryCheck[0].values.length).toBe(1);
  });

  test('shouldCompact works correctly after compaction', async () => {
    // Create 51 messages
    for (let i = 0; i < 51; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Message ' + i, ts, 'post-msg-' + i);
    }

    expect(service.shouldCompact('s1')).toBe(true);

    await service.compact('s1');

    // After compaction: 21 messages → shouldCompact should return false
    expect(service.shouldCompact('s1')).toBe(false);
  });

  test('compact updates session updated_at', async () => {
    // Create 51 messages
    for (let i = 0; i < 51; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', i % 2 === 0 ? 'user' : 'assistant', 'Message ' + i, ts, 'update-msg-' + i);
    }

    // Record original updated_at
    const before = db.exec("SELECT updated_at FROM sessions WHERE id = 's1'");
    const beforeTimestamp = before[0].values[0][0] as string;

    // Small delay to ensure timestamp differs
    await new Promise(r => setTimeout(r, 10));

    await service.compact('s1');

    const after = db.exec("SELECT updated_at FROM sessions WHERE id = 's1'");
    const afterTimestamp = after[0].values[0][0] as string;

    expect(afterTimestamp).not.toBe(beforeTimestamp);
  });

  test('compact does not delete messages if LLM call fails', async () => {
    // Create a mock engine that throws
    const failingEngine = {
      async *run(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<SSEEvent> {
        throw new Error('LLM service unavailable');
      },
    } as unknown as AgentEngine;

    const failingService = new CompactionService(failingEngine, () => db);

    // Create 51 messages
    for (let i = 0; i < 51; i++) {
      const ts = new Date(2024, 0, 1, 0, 0, i).toISOString();
      createMessage(db, 's1', 'user', 'Message ' + i, ts, 'fail-msg-' + i);
    }

    expect(countMessages(db, 's1')).toBe(51);

    // Compact should throw
    await expect(failingService.compact('s1')).rejects.toThrow('LLM service unavailable');

    // Messages should NOT be deleted
    expect(countMessages(db, 's1')).toBe(51);

    // All original messages should still be present
    for (let i = 0; i < 51; i++) {
      const check = db.exec("SELECT id FROM messages WHERE id = 'fail-msg-" + i + "'");
      expect(check[0].values.length).toBe(1);
    }
  });

  test('buildSummarizationPrompt includes messages as context', () => {
    const strategy = new FixedCountCompaction();
    const messages = [
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there' },
    ];

    const prompt = strategy.buildSummarizationPrompt(messages);

    expect(prompt).toContain('请总结以下对话的关键内容和结论：');
    expect(prompt).toContain('Hello');
    expect(prompt).toContain('Hi there');
  });

  test('FixedCountCompaction has correct default values', () => {
    const strategy = new FixedCountCompaction();

    expect(strategy.threshold).toBe(50);
    expect(strategy.compactCount).toBe(30);
    expect(strategy.keepCount).toBe(20);
  });
});

import type { Database } from 'sql.js';
import type { AgentEngine } from '../agent/AgentEngine.js';
import type { ChatMessage } from '../providers/types.js';
import { v4 as uuidv4 } from 'uuid';
import { queryAll, runQuery } from '../db/connection.js';

export interface CompactionStrategy {
  readonly threshold: number;
  readonly compactCount: number;
  readonly keepCount: number;
  buildSummarizationPrompt(messages: Array<{ role: string; content: string }>): string;
}

export class FixedCountCompaction implements CompactionStrategy {
  readonly threshold = 50;
  readonly compactCount = 30;
  readonly keepCount = 20;

  buildSummarizationPrompt(messages: Array<{ role: string; content: string }>): string {
    let prompt = '请总结以下对话的关键内容和结论：\n\n';
    for (const msg of messages) {
      prompt += `[${msg.role}]: ${msg.content}\n`;
    }
    return prompt;
  }
}

export class CompactionService {
  constructor(
    private agentEngine: AgentEngine,
    private getDb: () => Database,
    private strategy: CompactionStrategy = new FixedCountCompaction()
  ) {}

  shouldCompact(sessionId: string): boolean {
    const db = this.getDb();
    const rows = queryAll(
      db,
      'SELECT COUNT(*) as cnt FROM messages WHERE session_id = ?',
      [sessionId]
    );

    if (rows.length === 0) return false;
    const count = rows[0][0] as number;
    return count > this.strategy.threshold;
  }

  async compact(sessionId: string, model: string = 'deepseek-v4-pro'): Promise<void> {
    const db = this.getDb();

    const countRows = queryAll(
      db,
      'SELECT COUNT(*) as cnt FROM messages WHERE session_id = ?',
      [sessionId]
    );
    const totalCount = countRows.length > 0 ? (countRows[0][0] as number) : 0;

    if (totalCount <= this.strategy.threshold) {
      return;
    }

    const msgRows = queryAll(
      db,
      'SELECT id, role, content FROM messages WHERE session_id = ? ORDER BY created_at ASC',
      [sessionId]
    );

    if (msgRows.length === 0) return;

    const deleteCount = msgRows.length - this.strategy.keepCount;
    if (deleteCount <= 0) return;

    const messagesToDelete = msgRows.slice(0, deleteCount);

    const summaryInput: Array<{ role: string; content: string }> = messagesToDelete.map(
      (row: any[]) => ({ role: row[1] as string, content: row[2] as string })
    );

    const prompt = this.strategy.buildSummarizationPrompt(summaryInput);

    const summaryMessages: ChatMessage[] = [
      { role: 'user', content: prompt },
    ];

    let summaryContent = '';

    try {
      const stream = this.agentEngine.run(summaryMessages, { model });

      for await (const event of stream) {
        if (event.type === 'text_delta') {
          summaryContent += event.content;
        }
      }
    } catch (err) {
      throw err;
    }

    if (!summaryContent.trim()) {
      throw new Error('Compaction failed: empty summary from LLM');
    }

    // Delete the compacted messages by their IDs
    for (const row of messagesToDelete) {
      runQuery(db, 'DELETE FROM messages WHERE id = ?', [row[0] as string]);
    }

    // Insert summary message
    const summaryId = uuidv4();
    const now = new Date().toISOString();

    runQuery(
      db,
      'INSERT INTO messages (id, session_id, role, content, artifacts, token_usage, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [summaryId, sessionId, 'assistant', summaryContent, '[]', null, now]
    );

    // Update session timestamp
    runQuery(
      db,
      'UPDATE sessions SET updated_at = ? WHERE id = ?',
      [now, sessionId]
    );
  }
}

import type { Database } from 'sql.js';
import type { AgentEngine } from '../agent/AgentEngine.js';
import type { ChatMessage } from '../providers/types.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * CompactionStrategy defines the compaction behavior:
 *   - threshold: Minimum message count to trigger compaction
 *   - compactCount: Number of oldest messages to summarize
 *   - keepCount: Number of recent messages to preserve untouched
 */
export interface CompactionStrategy {
  readonly threshold: number;
  readonly compactCount: number;
  readonly keepCount: number;
  buildSummarizationPrompt(messages: Array<{ role: string; content: string }>): string;
}

/**
 * FixedCountCompaction is the default strategy:
 *   - Triggers at > 50 messages
 *   - Summarizes the oldest messages (keeping only the 20 most recent)
 *   - Inserts 1 summary message, resulting in 1 + 20 = 21 messages post-compaction
 */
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

/**
 * CompactionService manages conversation compaction — replacing a
 * long message history with a concise summary to save context space.
 */
export class CompactionService {
  constructor(
    private agentEngine: AgentEngine,
    private getDb: () => Database,
    private strategy: CompactionStrategy = new FixedCountCompaction()
  ) {}

  /**
   * Check whether a session's message count exceeds the compaction threshold.
   */
  shouldCompact(sessionId: string): boolean {
    const db = this.getDb();
    const escaped = sessionId.replace(/'/g, "''");

    const result = db.exec(
      "SELECT COUNT(*) as cnt FROM messages WHERE session_id = '" + escaped + "'"
    );

    if (!result || result.length === 0) return false;

    const count = result[0].values[0][0] as number;
    return count > this.strategy.threshold;
  }

  /**
   * Compact a session's message history.
   *
   * Algorithm:
   *   1. Check if compaction is needed (count > threshold)
   *   2. Fetch all messages ordered by created_at ASC
   *   3. Identify messages to delete (all except the keepCount most recent)
   *   4. Build summarization prompt from the deleted messages
   *   5. Call AgentEngine to generate the summary (safely — failure means no deletion)
   *   6. Delete the old messages by ID
   *   7. Insert the summary as a new assistant message
   *   8. Update session updated_at
   */
  async compact(sessionId: string): Promise<void> {
    const db = this.getDb();
    const escaped = sessionId.replace(/'/g, "''");

    // 1. Get total message count — early exit if not needed
    const countResult = db.exec(
      "SELECT COUNT(*) as cnt FROM messages WHERE session_id = '" + escaped + "'"
    );
    const totalCount = (
      countResult && countResult.length > 0
        ? countResult[0].values[0][0] as number
        : 0
    );

    if (totalCount <= this.strategy.threshold) {
      return;
    }

    // 2. Fetch messages ordered by created_at ASC
    const messagesResult = db.exec(
      "SELECT id, role, content FROM messages WHERE session_id = '" + escaped + "' ORDER BY created_at ASC"
    );

    if (!messagesResult || messagesResult.length === 0) {
      return;
    }

    const rows = messagesResult[0].values;
    const totalMessages = rows.length;

    // 3. Determine split point
    //    Keep: the last keepCount messages (most recent)
    //    Delete: everything else (oldest totalMessages - keepCount messages)
    const deleteCount = totalMessages - this.strategy.keepCount;

    if (deleteCount <= 0) {
      // Nothing to compact — keepCount >= total, so all messages are "recent"
      return;
    }

    const messagesToDelete = rows.slice(0, deleteCount);

    // 4. Build summarization prompt from messages to delete
    const summaryInput: Array<{ role: string; content: string }> = messagesToDelete.map(
      (row: any[]) => ({ role: row[1] as string, content: row[2] as string })
    );

    const prompt = this.strategy.buildSummarizationPrompt(summaryInput);

    // 5. Call AgentEngine to get the summary (collect before deleting anything)
    const summaryMessages: ChatMessage[] = [
      { role: 'user', content: prompt },
    ];

    let summaryContent = '';

    try {
      const stream = this.agentEngine.run(summaryMessages, { model: 'claude-sonnet-4-20250514' });

      for await (const event of stream) {
        if (event.type === 'text_delta') {
          summaryContent += event.content;
        }
      }
    } catch (err) {
      // If LLM call fails, do NOT delete any messages — rethrow
      throw err;
    }

    if (!summaryContent.trim()) {
      // If the summary is empty, don't proceed with deletion
      throw new Error('Compaction failed: empty summary from LLM');
    }

    // 6. Delete the compacted messages by their IDs
    for (const row of messagesToDelete) {
      const msgId = (row[0] as string).replace(/'/g, "''");
      db.run("DELETE FROM messages WHERE id = '" + msgId + "'");
    }

    // 7. Insert summary message
    const summaryId = uuidv4();
    const now = new Date().toISOString();

    db.run(
      "INSERT INTO messages (id, session_id, role, content, artifacts, token_usage, created_at) VALUES ('" +
        summaryId + "', '" + escaped + "', 'assistant', '" +
        summaryContent.replace(/'/g, "''") + "', '[]', NULL, '" + now + "')"
    );

    // 8. Update session updated_at
    db.run(
      "UPDATE sessions SET updated_at = '" + now + "' WHERE id = '" + escaped + "'"
    );
  }
}

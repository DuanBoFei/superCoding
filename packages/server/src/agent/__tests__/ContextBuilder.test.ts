import { describe, test, expect } from 'vitest';
import { ContextBuilder } from '../ContextBuilder.js';
import type { ChatMessage } from '../../providers/types.js';

const builder = new ContextBuilder();

// Test 1: System prompt includes artifact marker instructions
test('ContextBuilder includes artifact marker instructions', () => {
  const result = builder.build(
    [{ role: 'user', content: 'hi' }],
    { model: 'claude-sonnet-4-6' }
  );
  expect(result[0].role).toBe('system');
  expect(result[0].content).toContain('<artifact');
  expect(result[1].role).toBe('user');
});

// Test 2: Project files are injected with truncation
test('ContextBuilder injects project files with truncation', () => {
  const files = [{
    id: '1', projectId: 'p1', filename: 'app.ts', mimeType: 'text/typescript',
    content: 'x'.repeat(8000), sizeBytes: 8000, createdAt: '2026-01-01'
  }];
  const result = builder.build(
    [{ role: 'user', content: 'fix this' }],
    { model: 'gpt-4o' },
    files
  );
  expect(result[0].content).toContain('app.ts');
  expect(result[0].content).toContain('内容已截断');
});

// Test 3: Total file content limited to 40% of context window
test('ContextBuilder limits total file content to 40% of context window', () => {
  const files = Array.from({ length: 50 }, (_, i) => ({
    id: String(i), projectId: 'p1', filename: `file${i}.ts`,
    mimeType: 'text/typescript', content: 'a'.repeat(5000), sizeBytes: 5000,
    createdAt: '2026-01-01'
  }));
  const result = builder.build(
    [{ role: 'user', content: 'hi' }],
    { model: 'claude-sonnet-4-6', contextWindowTokens: 8000 },
    files
  );
  // 8000 * 0.4 = 3200 tokens max for files ≈ 12800 chars
  // Each file entry is ~5000+overhead chars, so only a few files fit
  const systemContent = result[0].content;
  expect(systemContent).toBeTruthy();
  // Should not include all 50 files
  const fileCount = (systemContent.match(/### file/g) || []).length;
  expect(fileCount).toBeLessThan(10);
});

// Test 4: No projectFiles → only user messages preserved
test('ContextBuilder returns user messages intact after system prompt', () => {
  const result = builder.build(
    [{ role: 'user', content: 'hello' }],
    { model: 'claude-sonnet-4-6' }
  );
  expect(result[1].role).toBe('user');
  expect(result[1].content).toBe('hello');
});

// Test 5: History messages all preserved
test('ContextBuilder keeps all history messages intact', () => {
  const history: ChatMessage[] = [
    { role: 'user', content: 'msg1' },
    { role: 'assistant', content: 'reply1' },
    { role: 'user', content: 'msg2' },
  ];
  const result = builder.build(history, { model: 'gpt-4o' });
  expect(result.length).toBe(4); // system + 3 history
  expect(result[1].content).toBe('msg1');
  expect(result[2].content).toBe('reply1');
  expect(result[3].content).toBe('msg2');
});

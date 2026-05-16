import { describe, test, expect, vi, beforeEach } from 'vitest';
import { ClaudeProvider } from '../claude.js';

// Mock @anthropic-ai/sdk
vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: vi.fn().mockImplementation((config: any) => {
      if (!config?.apiKey) throw new Error('Missing API key');
      return {
        messages: {
          stream: vi.fn(),
        },
      };
    }),
  };
});

function createMockStream(events: any[], finalUsage = { input_tokens: 10, output_tokens: 20 }) {
  const generator = (async function* () {
    for (const event of events) {
      yield event;
    }
  })();

  const mockStream = generator as any;
  mockStream.finalMessage = vi.fn().mockResolvedValue({
    usage: finalUsage,
  });
  return vi.fn().mockReturnValue(mockStream);
}

// Test 1: ClaudeProvider throws on missing API key
test('ClaudeProvider throws on missing API key', () => {
  // Temporarily remove env var
  const saved = process.env.CLAUDE_API_KEY;
  delete process.env.CLAUDE_API_KEY;
  expect(() => new ClaudeProvider()).toThrow('CLAUDE_API_KEY is required');
  process.env.CLAUDE_API_KEY = saved;
});

// Test 2: ClaudeProvider.chat yields text_delta events
test('ClaudeProvider.chat yields text_delta → done sequence', async () => {
  const provider = new ClaudeProvider('test-key');
  const mockStream = createMockStream([
    { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hello' } },
    { type: 'content_block_delta', delta: { type: 'text_delta', text: ' world' } },
  ]);
  (provider as any).client.messages.stream = mockStream;

  const events: any[] = [];
  for await (const e of provider.chat(
    [{ role: 'user', content: 'hi' }],
    { model: 'claude-sonnet-4-6' }
  )) {
    events.push(e);
  }

  expect(events.filter(e => e.type === 'text_delta').length).toBe(2);
  expect(events.at(-1)?.type).toBe('done');
  expect(events.at(-1)?.usage).toEqual({ input: 10, output: 20 });
});

// Test 3: ClaudeProvider handles error events
test('ClaudeProvider.chat yields error event on API error', async () => {
  const provider = new ClaudeProvider('test-key');
  const mockStream = vi.fn().mockImplementation(() => {
    const generator = (async function* () {
      const err: any = new Error('API Error');
      err.status = 429;
      throw err;
    })();
    const stream = generator as any;
    stream.finalMessage = vi.fn();
    return stream;
  });
  (provider as any).client.messages.stream = mockStream;

  const events: any[] = [];
  for await (const e of provider.chat(
    [{ role: 'user', content: 'hi' }],
    { model: 'claude-sonnet-4-6' }
  )) {
    events.push(e);
  }

  expect(events[0].type).toBe('error');
  expect(events[0].message).toContain('Rate limit');
});

// Test 4: AbortController support
test('ClaudeProvider.chat handles AbortSignal gracefully', async () => {
  const provider = new ClaudeProvider('test-key');
  const mockStream = vi.fn().mockImplementation(() => {
    const generator = (async function* () {
      const err: any = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    })();
    const stream = generator as any;
    stream.finalMessage = vi.fn();
    return stream;
  });
  (provider as any).client.messages.stream = mockStream;

  const events: any[] = [];
  const controller = new AbortController();
  for await (const e of provider.chat(
    [{ role: 'user', content: 'hi' }],
    { model: 'claude-sonnet-4-6', signal: controller.signal }
  )) {
    events.push(e);
  }

  expect(events[0].type).toBe('done');
});

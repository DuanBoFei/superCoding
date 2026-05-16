import { describe, test, expect, vi } from 'vitest';
import { OpenAIProvider } from '../openai.js';

// Mock openai SDK
vi.mock('openai', () => ({
  default: vi.fn().mockImplementation((config: any) => {
    if (!config?.apiKey) throw new Error('Missing API key');
    return {
      chat: {
        completions: {
          create: vi.fn(),
        },
      },
    };
  }),
}));

// Test 1: Throws on missing API key
test('OpenAIProvider throws on missing API key', () => {
  const saved = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  expect(() => new OpenAIProvider()).toThrow('OPENAI_API_KEY is required');
  process.env.OPENAI_API_KEY = saved;
});

// Test 2: Chat yields text_delta -> done
test('OpenAIProvider.chat yields text_delta -> done', async () => {
  const provider = new OpenAIProvider('test-key');
  const mockStream = (async function* () {
    yield { choices: [{ delta: { content: 'Hello' } }] };
    yield { choices: [{ delta: { content: ' world' } }], usage: { prompt_tokens: 5, completion_tokens: 2 } };
  })();
  (provider as any).client.chat.completions.create = vi.fn().mockResolvedValue(mockStream);

  const events: any[] = [];
  for await (const e of provider.chat(
    [{ role: 'user', content: 'hi' }],
    { model: 'gpt-4o' }
  )) {
    events.push(e);
  }

  expect(events.filter(e => e.type === 'text_delta').length).toBe(2);
  expect(events.at(-1)?.type).toBe('done');
});

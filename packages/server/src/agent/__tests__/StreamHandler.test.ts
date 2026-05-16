import { describe, test, expect } from 'vitest';
import { StreamHandler } from '../StreamHandler.js';
import type { SSEEvent } from '@claude-web/shared';

async function collect(generator: AsyncGenerator<SSEEvent>): Promise<SSEEvent[]> {
  const events: SSEEvent[] = [];
  for await (const e of generator) {
    events.push(e);
  }
  return events;
}

const handler = new StreamHandler();

// Test 1: text_delta pass-through
test('StreamHandler passes through text_delta events', async () => {
  async function* gen(): AsyncGenerator<SSEEvent> {
    yield { type: 'text_delta', content: 'Hello. This is a longer chunk of text that exceeds the buffering threshold so it gets passed through immediately. ' };
    yield { type: 'text_delta', content: 'And this is another long chunk that also exceeds the threshold for pass-through. End of text.' };
    yield { type: 'done', usage: { input: 10, output: 5 } };
  }
  const events = await collect(handler.process(gen()));
  expect(events.filter(e => e.type === 'text_delta').length).toBeGreaterThanOrEqual(2);
  expect(events.at(-1)?.type).toBe('done');
});

// Test 2: artifact_start/end emission
test('StreamHandler emits artifact_start when <artifact> tag opens', async () => {
  async function* gen(): AsyncGenerator<SSEEvent> {
    yield { type: 'text_delta', content: 'Before <artifact lang="ts">code</artifact> after' };
    yield { type: 'done', usage: { input: 10, output: 5 } };
  }
  const events = await collect(handler.process(gen()));
  const starts = events.filter(e => e.type === 'artifact_start');
  const ends = events.filter(e => e.type === 'artifact_end');
  expect(starts.length).toBe(1);
  expect(starts[0]).toMatchObject({ type: 'artifact_start', lang: 'ts' });
  expect(ends.length).toBe(1);
});

// Test 3: Done event with usage
test('StreamHandler emits done with usage', async () => {
  async function* gen(): AsyncGenerator<SSEEvent> {
    yield { type: 'done', usage: { input: 100, output: 50 } };
  }
  const events = await collect(handler.process(gen()));
  expect(events[0].type).toBe('done');
  expect((events[0] as any).usage).toEqual({ input: 100, output: 50 });
});

// Test 4: Error events passed through
test('StreamHandler emits error event when generator throws', async () => {
  async function* gen(): AsyncGenerator<SSEEvent> {
    yield { type: 'text_delta', content: 'before' };
    throw new Error('Boom');
  }
  const events = await collect(handler.process(gen()));
  expect(events.at(-1)?.type).toBe('error');
  expect((events.at(-1) as any).message).toContain('Boom');
});

// Test 5: Multiple artifact blocks
test('StreamHandler handles multiple artifact blocks', async () => {
  async function* gen(): AsyncGenerator<SSEEvent> {
    yield { type: 'text_delta', content: '<artifact lang="ts">a</artifact>' };
    yield { type: 'text_delta', content: '<artifact lang="py">b</artifact>' };
    yield { type: 'done', usage: { input: 10, output: 5 } };
  }
  const events = await collect(handler.process(gen()));
  const starts = events.filter(e => e.type === 'artifact_start');
  const ends = events.filter(e => e.type === 'artifact_end');
  expect(starts.length).toBe(2);
  expect(ends.length).toBe(2);
});

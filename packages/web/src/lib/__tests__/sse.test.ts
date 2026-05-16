import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { createSSEConnection } from '../sse.js';
import type { SSEEvent } from '@claude-web/shared';

/**
 * Helper: create a Response that streams SSE-formatted text.
 * Each SSEEvent is serialized as "data: <json>\n\n".
 */
function createSSEResponse(events: SSEEvent[]): Response {
  const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(body));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

/**
 * Helper: create a Response that emits events one-by-one with a small delay.
 * Useful for testing streaming behavior (multiple chunks).
 */
function createChunkedSSEResponse(eventChunks: SSEEvent[][]): Response {
  let closed = false;
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of eventChunks) {
        if (closed) return;
        const body = chunk.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
        controller.enqueue(new TextEncoder().encode(body));
      }
      controller.close();
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

describe('createSSEConnection', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('parses text_delta events', async () => {
    const events: SSEEvent[] = [
      { type: 'text_delta', content: 'Hello' },
      { type: 'text_delta', content: ' World' },
      { type: 'done', usage: { input: 10, output: 5 } },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(createSSEResponse(events)),
    );

    const conn = createSSEConnection('/api/chat/test', { message: 'hi', model: 'gpt-4' });
    const results: SSEEvent[] = [];

    const reader = conn.stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      results.push(value);
    }

    expect(results).toHaveLength(3);
    expect(results[0]).toEqual({ type: 'text_delta', content: 'Hello' });
    expect(results[1]).toEqual({ type: 'text_delta', content: ' World' });
    expect(results[2]).toEqual({ type: 'done', usage: { input: 10, output: 5 } });
  });

  test('parses artifact_start and artifact_end events', async () => {
    const events: SSEEvent[] = [
      { type: 'text_delta', content: 'Here is some code:' },
      { type: 'artifact_start', lang: 'typescript', position: 0 },
      { type: 'text_delta', content: 'const x = 1;' },
      { type: 'artifact_end', lang: 'typescript', position: 0 },
      { type: 'done', usage: { input: 20, output: 15 } },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(createSSEResponse(events)),
    );

    const conn = createSSEConnection('/api/chat/test', { message: 'code', model: 'gpt-4' });
    const results: SSEEvent[] = [];

    const reader = conn.stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      results.push(value);
    }

    expect(results).toHaveLength(5);
    expect(results[1]).toEqual({ type: 'artifact_start', lang: 'typescript', position: 0 });
    expect(results[3]).toEqual({ type: 'artifact_end', lang: 'typescript', position: 0 });
  });

  test('handles done event correctly', async () => {
    const events: SSEEvent[] = [
      { type: 'done', usage: { input: 100, output: 50 } },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(createSSEResponse(events)),
    );

    const conn = createSSEConnection('/api/chat/test', { message: 'hi', model: 'gpt-4' });
    const results: SSEEvent[] = [];

    const reader = conn.stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      results.push(value);
    }

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({ type: 'done', usage: { input: 100, output: 50 } });
  });

  test('throws an Error for SSE error events', async () => {
    const events: SSEEvent[] = [
      { type: 'error', message: 'Something went wrong' },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(createSSEResponse(events)),
    );

    const conn = createSSEConnection('/api/chat/test', { message: 'hi', model: 'gpt-4' });

    const reader = conn.stream.getReader();
    await expect(reader.read()).rejects.toThrow('Something went wrong');
  });

  test('abort cancels the fetch request and closes the stream', async () => {
    let abortRejected = false;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, options: RequestInit) => {
        return new Promise((_resolve, reject) => {
          if (options.signal) {
            options.signal.addEventListener('abort', () => {
              abortRejected = true;
              reject(new DOMException('The user aborted a request.', 'AbortError'));
            });
          }
        });
      }),
    );

    const conn = createSSEConnection('/api/chat/test', { message: 'hi', model: 'gpt-4' });
    conn.abort();

    // After abort, the stream should close cleanly (abort is intentional, not an error)
    const reader = conn.stream.getReader();
    const result = await reader.read();
    expect(result.done).toBe(true);
    expect(abortRejected).toBe(true);
  });

  test('posts to the correct URL with JSON body', async () => {
    const events: SSEEvent[] = [
      { type: 'done', usage: { input: 1, output: 1 } },
    ];

    const fetchMock = vi.fn().mockResolvedValue(createSSEResponse(events));
    vi.stubGlobal('fetch', fetchMock);

    const conn = createSSEConnection('/api/chat/session-1', { message: 'hello', model: 'claude-3' });

    const reader = conn.stream.getReader();
    // Drain stream
    while (true) {
      const { done } = await reader.read();
      if (done) break;
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/chat/session-1',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        }),
        body: JSON.stringify({ message: 'hello', model: 'claude-3' }),
      }),
    );
  });

  test('handles multiple events in a single chunk', async () => {
    // SSE format with multiple events in one data chunk
    const body =
      'data: {"type":"text_delta","content":"A"}\n\n' +
      'data: {"type":"text_delta","content":"B"}\n\n' +
      'data: {"type":"done","usage":{"input":1,"output":2}}\n\n';

    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(body));
        controller.close();
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(stream, { status: 200 })),
    );

    const conn = createSSEConnection('/api/chat/test', { message: 'hi', model: 'gpt-4' });
    const results: SSEEvent[] = [];

    const reader = conn.stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      results.push(value);
    }

    expect(results).toHaveLength(3);
    expect(results[0]).toEqual({ type: 'text_delta', content: 'A' });
    expect(results[1]).toEqual({ type: 'text_delta', content: 'B' });
    expect(results[2]).toEqual({ type: 'done', usage: { input: 1, output: 2 } });
  });

  test('handles split events across chunks (buffering)', async () => {
    // Send first part of an event in one chunk, rest in another
    const chunk1 = 'data: {"type":"text_delta","con';
    const chunk2 = 'tent":"partial"}\n\n' + 'data: {"type":"done","usage":{"input":1,"output":1}}\n\n';

    const chunks = [chunk1, chunk2];
    let chunkIndex = 0;
    const stream = new ReadableStream({
      pull(controller) {
        if (chunkIndex < chunks.length) {
          controller.enqueue(new TextEncoder().encode(chunks[chunkIndex]));
          chunkIndex++;
        } else {
          controller.close();
        }
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(stream, { status: 200 })),
    );

    const conn = createSSEConnection('/api/chat/test', { message: 'hi', model: 'gpt-4' });
    const results: SSEEvent[] = [];

    const reader = conn.stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      results.push(value);
    }

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({ type: 'text_delta', content: 'partial' });
    expect(results[1]).toEqual({ type: 'done', usage: { input: 1, output: 1 } });
  });
});

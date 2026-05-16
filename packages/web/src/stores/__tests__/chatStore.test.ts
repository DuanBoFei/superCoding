import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { useChatStore } from '../chatStore.js';
import type { SSEEvent } from '@claude-web/shared';

/**
 * Helper: create a fetch mock that returns SSE events as a stream.
 */
function createSSEMockFetch(events: SSEEvent[]): ReturnType<typeof vi.fn> {
  const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(body));
      controller.close();
    },
  });
  return vi.fn().mockResolvedValue(new Response(stream, { status: 200 }));
}

/**
 * Helper: create a fetch mock with chunked SSE events (simulates streaming).
 */
function createChunkedSSEFetch(eventChunks: SSEEvent[][]): ReturnType<typeof vi.fn> {
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of eventChunks) {
        const body = chunk.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
        controller.enqueue(new TextEncoder().encode(body));
      }
      controller.close();
    },
  });
  return vi.fn().mockResolvedValue(new Response(stream, { status: 200 }));
}

describe('chatStore', () => {
  beforeEach(() => {
    // Reset store state before each test
    useChatStore.setState({
      messages: [],
      isStreaming: false,
      error: null,
      currentSessionId: null,
      _abortController: null,
      _artifactBuffers: {},
      _artifactOrder: [],
      _streamReader: null,
    });
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('initial state: empty messages, not streaming', () => {
    const state = useChatStore.getState();
    expect(state.messages).toEqual([]);
    expect(state.isStreaming).toBe(false);
    expect(state.error).toBeNull();
    expect(state.currentSessionId).toBeNull();
  });

  test('sendMessage adds user message optimistically', async () => {
    const events: SSEEvent[] = [
      { type: 'text_delta', content: 'Hello back' },
      { type: 'done', usage: { input: 5, output: 3 } },
    ];

    vi.stubGlobal('fetch', createSSEMockFetch(events));

    // Set session ID first
    useChatStore.getState().setSessionId('session-1');

    const sendPromise = useChatStore.getState().sendMessage('Hello', 'claude-3');

    // Immediately after calling sendMessage, user message should be in state
    const stateAfterCall = useChatStore.getState();
    expect(stateAfterCall.messages).toHaveLength(2); // user + pending assistant
    expect(stateAfterCall.messages[0]).toMatchObject({
      role: 'user',
      content: 'Hello',
      sessionId: 'session-1',
    });
    expect(stateAfterCall.isStreaming).toBe(true);

    await sendPromise;

    // After completion
    const finalState = useChatStore.getState();
    expect(finalState.messages).toHaveLength(2);
    expect(finalState.messages[1].role).toBe('assistant');
    expect(finalState.messages[1].content).toBe('Hello back');
    expect(finalState.isStreaming).toBe(false);
  });

  test('isStreaming=true during sendMessage', async () => {
    const events: SSEEvent[] = [
      { type: 'text_delta', content: 'slow response' },
      { type: 'done', usage: { input: 5, output: 2 } },
    ];

    vi.stubGlobal('fetch', createSSEMockFetch(events));
    useChatStore.getState().setSessionId('session-1');

    const sendPromise = useChatStore.getState().sendMessage('Hi', 'gpt-4');

    // While promise hasn't resolved yet, isStreaming should be true
    const midState = useChatStore.getState();
    expect(midState.isStreaming).toBe(true);

    await sendPromise;

    const finalState = useChatStore.getState();
    expect(finalState.isStreaming).toBe(false);
  });

  test('text_delta appends to assistant message content', async () => {
    const events: SSEEvent[] = [
      { type: 'text_delta', content: 'Part 1 ' },
      { type: 'text_delta', content: 'Part 2 ' },
      { type: 'text_delta', content: 'Part 3' },
      { type: 'done', usage: { input: 10, output: 7 } },
    ];

    vi.stubGlobal('fetch', createSSEMockFetch(events));
    useChatStore.getState().setSessionId('session-1');

    await useChatStore.getState().sendMessage('Tell me a story', 'claude-3');

    const state = useChatStore.getState();
    expect(state.messages).toHaveLength(2);
    expect(state.messages[1].content).toBe('Part 1 Part 2 Part 3');
  });

  test('abortStream stops streaming, keeps partial content', async () => {
    // Use a fetch that emits one event and then hangs (never closes)
    let cancelCalled = false;
    const bodyStream = new ReadableStream({
      start(controller) {
        const event: SSEEvent = { type: 'text_delta', content: 'partial response...' };
        controller.enqueue(
          new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`),
        );
        // Don't close - simulate an ongoing stream
      },
      cancel() {
        cancelCalled = true;
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(bodyStream, { status: 200 })),
    );
    useChatStore.getState().setSessionId('session-1');

    // Start sendMessage; it will block waiting for more events after the first one
    const sendPromise = useChatStore.getState().sendMessage('Long query', 'gpt-4');

    // Poll until the text_delta content arrives
    await vi.waitFor(
      () => {
        const state = useChatStore.getState();
        const msgs = state.messages;
        return msgs.length >= 2 && msgs[1].content.includes('partial');
      },
      { timeout: 2000, interval: 5 },
    );

    // Flush microtasks to ensure all synchronous state updates have settled
    await new Promise<void>((resolve) => setTimeout(resolve, 10));

    // Verify content arrived
    const midState = useChatStore.getState();
    expect(midState.isStreaming).toBe(true);
    expect(midState.messages[1].content).toBe('partial response...');

    // Abort while still streaming
    useChatStore.getState().abortStream();

    // sendMessage should resolve now (abort closes streams cleanly)
    await sendPromise;

    const finalState = useChatStore.getState();
    expect(finalState.isStreaming).toBe(false);
    expect(finalState.messages).toHaveLength(2);
    expect(finalState.messages[1].content).toBe('partial response...');
    expect(cancelCalled).toBe(true);
  });

  test('done event sets tokenUsage on assistant message', async () => {
    const events: SSEEvent[] = [
      { type: 'text_delta', content: 'Final answer' },
      { type: 'done', usage: { input: 42, output: 99 } },
    ];

    vi.stubGlobal('fetch', createSSEMockFetch(events));
    useChatStore.getState().setSessionId('session-1');

    await useChatStore.getState().sendMessage('Question', 'claude-3');

    const state = useChatStore.getState();
    expect(state.messages[1].tokenUsage).toEqual({ input: 42, output: 99 });
  });

  test('error event sets error message and stops streaming', async () => {
    const events: SSEEvent[] = [
      { type: 'error', message: 'Internal server error' },
    ];

    vi.stubGlobal('fetch', createSSEMockFetch(events));
    useChatStore.getState().setSessionId('session-1');

    await useChatStore.getState().sendMessage('Trigger error', 'gpt-4');

    const state = useChatStore.getState();
    expect(state.error).toBe('Internal server error');
    expect(state.isStreaming).toBe(false);
  });

  test('clearMessages empties the messages array', () => {
    useChatStore.setState({
      messages: [
        {
          id: 'msg-1',
          sessionId: 's1',
          role: 'user',
          content: 'test',
          artifacts: [],
          tokenUsage: null,
          createdAt: new Date().toISOString(),
        },
      ],
    });

    expect(useChatStore.getState().messages).toHaveLength(1);

    useChatStore.getState().clearMessages();

    expect(useChatStore.getState().messages).toEqual([]);
  });

  test('setError updates error state', () => {
    useChatStore.getState().setError('Something bad');
    expect(useChatStore.getState().error).toBe('Something bad');

    useChatStore.getState().setError(null);
    expect(useChatStore.getState().error).toBeNull();
  });

  test('setSessionId updates currentSessionId', () => {
    useChatStore.getState().setSessionId('abc-123');
    expect(useChatStore.getState().currentSessionId).toBe('abc-123');
  });

  test('chatStore adds artifact to assistant message on artifact_end', async () => {
    const events: SSEEvent[] = [
      { type: 'text_delta', content: 'Here is some code:\n' },
      { type: 'artifact_start', lang: 'typescript', position: 0 },
      { type: 'text_delta', content: 'const x = 1;\nconst y = 2;' },
      { type: 'artifact_end', lang: 'typescript', position: 0 },
      { type: 'text_delta', content: '\nThat was some code.' },
      { type: 'done', usage: { input: 10, output: 20 } },
    ];

    vi.stubGlobal('fetch', createSSEMockFetch(events));
    useChatStore.getState().setSessionId('session-1');

    await useChatStore.getState().sendMessage('Write code', 'claude-3');

    const state = useChatStore.getState();
    expect(state.messages).toHaveLength(2);

    const assistantMsg = state.messages[1];
    expect(assistantMsg.role).toBe('assistant');
    expect(assistantMsg.content).toContain('Here is some code:');
    expect(assistantMsg.content).toContain('That was some code.');

    // Should have the artifact
    expect(assistantMsg.artifacts).toHaveLength(1);
    expect(assistantMsg.artifacts[0]).toEqual({
      lang: 'typescript',
      content: 'const x = 1;\nconst y = 2;',
    });
  });

  test('chatStore handles multiple artifacts in one message', async () => {
    const events: SSEEvent[] = [
      { type: 'artifact_start', lang: 'typescript', position: 0 },
      { type: 'text_delta', content: 'const a = 1;' },
      { type: 'artifact_end', lang: 'typescript', position: 0 },
      { type: 'text_delta', content: '\n' },
      { type: 'artifact_start', lang: 'python', position: 1 },
      { type: 'text_delta', content: 'print("hello")' },
      { type: 'artifact_end', lang: 'python', position: 1 },
      { type: 'done', usage: { input: 5, output: 15 } },
    ];

    vi.stubGlobal('fetch', createSSEMockFetch(events));
    useChatStore.getState().setSessionId('session-1');

    await useChatStore.getState().sendMessage('Write two things', 'claude-3');

    const state = useChatStore.getState();
    const assistantMsg = state.messages[1];

    expect(assistantMsg.artifacts).toHaveLength(2);
    expect(assistantMsg.artifacts[0]).toEqual({
      lang: 'typescript',
      content: 'const a = 1;',
    });
    expect(assistantMsg.artifacts[1]).toEqual({
      lang: 'python',
      content: 'print("hello")',
    });
  });

  test('_artifactBuffers is cleaned up after artifact_end', async () => {
    const events: SSEEvent[] = [
      { type: 'artifact_start', lang: 'typescript', position: 0 },
      { type: 'text_delta', content: 'const x = 1;' },
      { type: 'artifact_end', lang: 'typescript', position: 0 },
      { type: 'done', usage: { input: 5, output: 5 } },
    ];

    vi.stubGlobal('fetch', createSSEMockFetch(events));
    useChatStore.getState().setSessionId('session-1');

    await useChatStore.getState().sendMessage('Code please', 'claude-3');

    const state = useChatStore.getState();
    // _artifactBuffers should not have the finalized artifact position
    const buffers = (state as any)._artifactBuffers;
    expect(buffers).toBeDefined();
    expect(buffers[0]).toBeUndefined();
  });
});

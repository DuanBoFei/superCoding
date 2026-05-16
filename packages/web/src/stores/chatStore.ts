import { create } from 'zustand';
import { createSSEConnection } from '../lib/sse.js';
import type { Message, TokenUsage } from '@claude-web/shared';
import type { SSEEvent } from '@claude-web/shared';

function generateId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

interface ArtifactBuffer {
  lang: string;
  content: string;
}

interface ChatState {
  messages: Message[];
  isStreaming: boolean;
  error: string | null;
  currentSessionId: string | null;
  _streamReader: ReadableStreamDefaultReader<SSEEvent> | null;
  /** Track in-progress artifacts by position. Keyed by position number. */
  _artifactBuffers: Record<number, ArtifactBuffer>;
  /** Stack of artifact positions — the last one is the innermost active artifact. */
  _artifactOrder: number[];

  sendMessage: (text: string, model: string) => Promise<void>;
  abortStream: () => void;
  clearMessages: () => void;
  setError: (error: string | null) => void;
  setSessionId: (id: string) => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  isStreaming: false,
  error: null,
  currentSessionId: null,
  _streamReader: null,
  _artifactBuffers: {},
  _artifactOrder: [],

  setSessionId: (id: string) => {
    set({ currentSessionId: id });
  },

  setError: (error: string | null) => {
    set({ error });
  },

  clearMessages: () => {
    set({ messages: [], error: null, _artifactBuffers: {}, _artifactOrder: [] });
  },

  abortStream: () => {
    const { _streamReader } = get();
    if (_streamReader) {
      _streamReader.cancel('User aborted').catch(() => {});
    }
    set({ isStreaming: false, _streamReader: null, _artifactBuffers: {}, _artifactOrder: [] });
  },

  sendMessage: async (text: string, model: string) => {
    const { currentSessionId } = get();
    if (!currentSessionId) {
      set({ error: 'No active session' });
      return;
    }

    // Clear error and set streaming
    set({ error: null, isStreaming: true });

    // Optimistically add user message
    const userMessage: Message = {
      id: generateId(),
      sessionId: currentSessionId,
      role: 'user',
      content: text,
      artifacts: [],
      tokenUsage: null,
      createdAt: new Date().toISOString(),
    };

    // Create pending assistant message
    const assistantMessage: Message = {
      id: generateId(),
      sessionId: currentSessionId,
      role: 'assistant',
      content: '',
      artifacts: [],
      tokenUsage: null,
      createdAt: new Date().toISOString(),
    };

    set({
      messages: [...get().messages, userMessage, assistantMessage],
      _artifactBuffers: {},
      _artifactOrder: [],
    });

    // Create SSE connection and get reader
    const conn = createSSEConnection(
      `/api/chat/${encodeURIComponent(currentSessionId)}`,
      { message: text, model },
    );

    const reader = conn.stream.getReader();
    set({ _streamReader: reader });

    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        const state = get();

        switch (value.type) {
          case 'text_delta': {
            // Append to the last assistant message
            const updated = [...state.messages];
            const last = updated[updated.length - 1];
            if (last && last.role === 'assistant') {
              updated[updated.length - 1] = {
                ...last,
                content: last.content + value.content,
              };
            }

            // Also append to the innermost active artifact if there is one
            const { _artifactOrder, _artifactBuffers } = state;
            let newBuffers = _artifactBuffers;
            if (_artifactOrder.length > 0) {
              const activePosition = _artifactOrder[_artifactOrder.length - 1];
              const activeBuffer = _artifactBuffers[activePosition];
              if (activeBuffer) {
                newBuffers = {
                  ..._artifactBuffers,
                  [activePosition]: {
                    ...activeBuffer,
                    content: activeBuffer.content + value.content,
                  },
                };
              }
            }

            set({ messages: updated, _artifactBuffers: newBuffers });
            break;
          }

          case 'artifact_start': {
            // Track this artifact position for content collection
            const artifactState = get();
            const newBuffers = { ...artifactState._artifactBuffers };
            newBuffers[value.position] = { lang: value.lang, content: '' };
            set({
              _artifactBuffers: newBuffers,
              _artifactOrder: [...artifactState._artifactOrder, value.position],
            });
            break;
          }

          case 'artifact_end': {
            // Finalize the artifact: add to assistant message's artifacts array
            const artifactState = get();
            const art = artifactState._artifactBuffers[value.position];
            if (art) {
              const updated = [...artifactState.messages];
              const last = updated[updated.length - 1];
              if (last && last.role === 'assistant') {
                updated[updated.length - 1] = {
                  ...last,
                  artifacts: [
                    ...last.artifacts,
                    { lang: art.lang, content: art.content },
                  ],
                };
                const newBuffers = { ...artifactState._artifactBuffers };
                delete newBuffers[value.position];
                // Remove this position from the order stack
                const newOrder = artifactState._artifactOrder.filter(
                  (p) => p !== value.position,
                );
                set({
                  messages: updated,
                  _artifactBuffers: newBuffers,
                  _artifactOrder: newOrder,
                });
              }
            }
            break;
          }

          case 'done': {
            const usage: TokenUsage = {
              input: value.usage.input,
              output: value.usage.output,
            };
            const doneMessages = [...state.messages];
            const last = doneMessages[doneMessages.length - 1];
            if (last && last.role === 'assistant') {
              doneMessages[doneMessages.length - 1] = {
                ...last,
                tokenUsage: usage,
              };
            }
            set({
              messages: doneMessages,
              isStreaming: false,
              _streamReader: null,
            });
            return;
          }

          case 'error': {
            set({
              error: value.message,
              isStreaming: false,
              _streamReader: null,
            });
            return;
          }
        }
      }
    } catch (err: unknown) {
      // If aborted by user, keep what we have
      if (
        err instanceof DOMException &&
        err.name === 'AbortError'
      ) {
        set({ isStreaming: false, _streamReader: null });
        return;
      }

      // If we got an SSE error event (thrown from the stream), mark as error
      if (err instanceof Error) {
        set({
          error: err.message,
          isStreaming: false,
          _streamReader: null,
        });
      } else {
        set({
          error: 'Connection failed',
          isStreaming: false,
          _streamReader: null,
        });
      }
    } finally {
      // Clean up reader reference if we still have it
      const final = get();
      if (final._streamReader === reader) {
        set({ _streamReader: null });
      }
    }
  },
}));

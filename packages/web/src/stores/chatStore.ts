import { create } from 'zustand';
import { createSSEConnection } from '../lib/sse.js';
import type { Message, TokenUsage } from '@claude-web/shared';
import type { SSEEvent } from '@claude-web/shared';

function generateId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

interface ChatState {
  messages: Message[];
  isStreaming: boolean;
  error: string | null;
  currentSessionId: string | null;
  _streamReader: ReadableStreamDefaultReader<SSEEvent> | null;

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

  setSessionId: (id: string) => {
    set({ currentSessionId: id });
  },

  setError: (error: string | null) => {
    set({ error });
  },

  clearMessages: () => {
    set({ messages: [], error: null });
  },

  abortStream: () => {
    const { _streamReader } = get();
    if (_streamReader) {
      _streamReader.cancel('User aborted').catch(() => {});
    }
    set({ isStreaming: false, _streamReader: null });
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
              set({ messages: updated });
            }
            break;
          }

          case 'artifact_start': {
            // Full artifact handling will be in T12/T13
            break;
          }

          case 'artifact_end': {
            // Full artifact handling will be in T12/T13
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

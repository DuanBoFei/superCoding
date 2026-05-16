import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { Message, ModelInfo } from '@claude-web/shared';

// We track the current mock store state so tests can override it
let mockState: {
  messages: Message[];
  isStreaming: boolean;
  error: string | null;
  currentSessionId: string | null;
  sendMessage: ReturnType<typeof vi.fn>;
  abortStream: ReturnType<typeof vi.fn>;
  clearMessages: ReturnType<typeof vi.fn>;
  setError: ReturnType<typeof vi.fn>;
  setSessionId: ReturnType<typeof vi.fn>;
};

vi.mock('../../../stores/chatStore.js', () => ({
  useChatStore: (selector?: (state: typeof mockState) => unknown) => {
    if (selector) return selector(mockState);
    return mockState;
  },
}));

// Mock modelStore
let mockModelState: {
  availableModels: ModelInfo[];
  selectedModel: string;
  isLoading: boolean;
  fetchModels: ReturnType<typeof vi.fn>;
  setModel: ReturnType<typeof vi.fn>;
};

vi.mock('../../../stores/modelStore.js', () => ({
  useModelStore: (selector?: (state: typeof mockModelState) => unknown) => {
    if (selector) return selector(mockModelState);
    return mockModelState;
  },
}));

// Dynamic import so the mock is set up before module loads
const ChatViewModule = await import('../ChatView.js');
const { ChatView } = ChatViewModule;

describe('ChatView', () => {
  beforeEach(() => {
    mockState = {
      messages: [],
      isStreaming: false,
      error: null,
      currentSessionId: 'session-1',
      sendMessage: vi.fn().mockResolvedValue(undefined),
      abortStream: vi.fn(),
      clearMessages: vi.fn(),
      setError: vi.fn(),
      setSessionId: vi.fn(),
    };
    mockModelState = {
      availableModels: [
        { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'anthropic' },
        { id: 'gpt-4o', name: 'GPT-4o', provider: 'openai' },
      ],
      selectedModel: 'claude-sonnet-4-6',
      isLoading: false,
      fetchModels: vi.fn().mockResolvedValue(undefined),
      setModel: vi.fn(),
    };
    Element.prototype.scrollIntoView = vi.fn();
  });

  test('renders empty state when no messages', () => {
    render(<ChatView />);
    expect(screen.getByText('开始对话吧')).toBeInTheDocument();
  });

  test('renders chat input area', () => {
    render(<ChatView />);
    expect(screen.getByPlaceholderText('输入消息...')).toBeInTheDocument();
    expect(screen.getByText('发送')).toBeInTheDocument();
  });

  test('renders messages from store', () => {
    mockState.messages = [
      {
        id: 'm1',
        sessionId: 'session-1',
        role: 'user',
        content: 'Hello there',
        artifacts: [],
        tokenUsage: null,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'm2',
        sessionId: 'session-1',
        role: 'assistant',
        content: 'Hi! How can I help?',
        artifacts: [],
        tokenUsage: null,
        createdAt: new Date().toISOString(),
      },
    ];

    render(<ChatView />);

    expect(screen.getByText('Hello there')).toBeInTheDocument();
    expect(screen.getByText('Hi! How can I help?')).toBeInTheDocument();
  });

  test('shows error banner when error is set', () => {
    mockState.error = 'Something went wrong';

    render(<ChatView />);

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    // Should have a dismiss button
    const dismissButton = screen.getByRole('button', { name: /dismiss|close|关闭|×/i });
    expect(dismissButton).toBeInTheDocument();
  });

  test('does not show error banner when no error', () => {
    mockState.error = null;

    render(<ChatView />);

    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument();
  });

  test('shows 中断 button when streaming', () => {
    mockState.isStreaming = true;

    render(<ChatView />);

    expect(screen.getByText('中断')).toBeInTheDocument();
    expect(screen.queryByText('发送')).not.toBeInTheDocument();
  });

  test('shows 发送 button when not streaming', () => {
    mockState.isStreaming = false;

    render(<ChatView />);

    expect(screen.getByText('发送')).toBeInTheDocument();
    expect(screen.queryByText('中断')).not.toBeInTheDocument();
  });
});

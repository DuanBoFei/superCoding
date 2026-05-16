import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MessageList } from '../MessageList.js';
import type { Message } from '@claude-web/shared';

function createMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: 'msg-1',
    sessionId: 'session-1',
    role: 'user',
    content: 'Hello',
    artifacts: [],
    tokenUsage: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('MessageList', () => {
  beforeEach(() => {
    // Mock scrollIntoView since jsdom doesn't support it
    Element.prototype.scrollIntoView = vi.fn();
  });

  test('shows empty state when no messages', () => {
    render(<MessageList messages={[]} isStreaming={false} />);
    expect(screen.getByText('开始对话吧')).toBeInTheDocument();
  });

  test('renders list of messages', () => {
    const messages: Message[] = [
      createMessage({ id: 'm1', role: 'user', content: 'Hello' }),
      createMessage({ id: 'm2', role: 'assistant', content: 'Hi there' }),
      createMessage({ id: 'm3', role: 'user', content: 'How are you?' }),
    ];

    render(<MessageList messages={messages} isStreaming={false} />);

    expect(screen.getByText('Hello')).toBeInTheDocument();
    expect(screen.getByText('Hi there')).toBeInTheDocument();
    expect(screen.getByText('How are you?')).toBeInTheDocument();
  });

  test('does not show empty state when messages exist', () => {
    const messages: Message[] = [
      createMessage({ id: 'm1', role: 'user', content: 'Hello' }),
    ];

    render(<MessageList messages={messages} isStreaming={false} />);

    expect(screen.queryByText('开始对话吧')).not.toBeInTheDocument();
  });

  test('auto-scrolls to bottom when messages change', () => {
    const messages: Message[] = [
      createMessage({ id: 'm1', role: 'user', content: 'Message 1' }),
    ];

    const { rerender } = render(
      <MessageList messages={messages} isStreaming={false} />,
    );

    // scrollIntoView should be called at least once after initial render
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();

    // Reset mock to check it's called again on re-render with more messages
    vi.mocked(Element.prototype.scrollIntoView).mockClear();

    const moreMessages: Message[] = [
      ...messages,
      createMessage({ id: 'm2', role: 'assistant', content: 'Message 2' }),
    ];

    rerender(<MessageList messages={moreMessages} isStreaming={false} />);

    // Should scroll again when messages change
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  test('empty state is centered with gray color', () => {
    render(<MessageList messages={[]} isStreaming={false} />);
    const emptyText = screen.getByText('开始对话吧');

    expect(emptyText.className).toMatch(/text-gray/);
    // Check for centering
    expect(emptyText.parentElement?.className).toMatch(/flex|center/);
  });
});

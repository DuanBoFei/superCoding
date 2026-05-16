import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MessageBubble } from '../MessageBubble.js';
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

describe('MessageBubble', () => {
  test('renders user message right-aligned', () => {
    const msg = createMessage({ role: 'user', content: 'Hello from user' });
    render(<MessageBubble message={msg} isStreaming={false} />);

    const content = screen.getByText('Hello from user');
    expect(content).toBeInTheDocument();
    // Container should have text-right or flex items-end equivalent
    expect(content.closest('[class*="flex"]')).toBeTruthy();
  });

  test('renders assistant message left-aligned', () => {
    const msg = createMessage({ role: 'assistant', content: 'Hello from assistant' });
    render(<MessageBubble message={msg} isStreaming={false} />);

    const content = screen.getByText('Hello from assistant');
    expect(content).toBeInTheDocument();
  });

  test('does not show blinking cursor when not streaming', () => {
    const msg = createMessage({ role: 'assistant', content: 'Complete response' });
    const { container } = render(<MessageBubble message={msg} isStreaming={false} />);

    // No blinking cursor element
    expect(container.querySelector('[class*="blink"]')).toBeNull();
    expect(container.querySelector('[class*="animate"]')).toBeNull();
  });

  test('shows blinking cursor when streaming', () => {
    const msg = createMessage({ role: 'assistant', content: 'Partial...' });
    const { container } = render(<MessageBubble message={msg} isStreaming={true} />);

    // Should have a blinking cursor indicator
    const cursor = container.querySelector('[data-testid="streaming-cursor"]');
    expect(cursor).toBeInTheDocument();
  });

  test('renders bold markdown using **', () => {
    const msg = createMessage({
      role: 'assistant',
      content: 'This is **very bold** text',
    });
    const { container } = render(<MessageBubble message={msg} isStreaming={false} />);

    const strong = container.querySelector('strong');
    expect(strong).toBeInTheDocument();
    expect(strong!.textContent).toBe('very bold');
  });

  test('renders italic markdown using *', () => {
    const msg = createMessage({
      role: 'assistant',
      content: 'This is *italic* text',
    });
    const { container } = render(<MessageBubble message={msg} isStreaming={false} />);

    const em = container.querySelector('em');
    expect(em).toBeInTheDocument();
    expect(em!.textContent).toBe('italic');
  });

  test('renders inline code markdown using backticks', () => {
    const msg = createMessage({
      role: 'assistant',
      content: 'Use the `console.log()` function',
    });
    const { container } = render(<MessageBubble message={msg} isStreaming={false} />);

    const code = container.querySelector('code');
    expect(code).toBeInTheDocument();
    expect(code!.textContent).toBe('console.log()');
  });

  test('renders code blocks with pre and code tags', () => {
    const msg = createMessage({
      role: 'assistant',
      content: 'Here is some code:\n```\nconst x = 1;\nconst y = 2;\n```',
    });
    const { container } = render(<MessageBubble message={msg} isStreaming={false} />);

    const pre = container.querySelector('pre');
    expect(pre).toBeInTheDocument();
    const codeInside = pre!.querySelector('code');
    expect(codeInside).toBeInTheDocument();
    expect(codeInside!.textContent).toContain('const x = 1');
    expect(codeInside!.textContent).toContain('const y = 2');
  });

  test('renders code block with language annotation', () => {
    const msg = createMessage({
      role: 'assistant',
      content: 'TypeScript example:\n```typescript\nconst x: number = 1;\n```',
    });
    const { container } = render(<MessageBubble message={msg} isStreaming={false} />);

    const pre = container.querySelector('pre');
    expect(pre).toBeInTheDocument();
    const codeInside = pre!.querySelector('code');
    expect(codeInside!.textContent).toContain('const x: number = 1');
  });

  test('preserves newlines in content with white-space pre-wrap', () => {
    const msg = createMessage({
      role: 'user',
      content: 'Line 1\nLine 2\nLine 3',
    });
    const { container } = render(<MessageBubble message={msg} isStreaming={false} />);

    const messageDiv = container.querySelector('[class*="pre-wrap"]');
    expect(messageDiv).toBeInTheDocument();
    expect(messageDiv!.textContent).toContain('Line 1');
    expect(messageDiv!.textContent).toContain('Line 2');
  });

  test('renders user message with blue background', () => {
    const msg = createMessage({ role: 'user', content: 'User message' });
    render(<MessageBubble message={msg} isStreaming={false} />);

    // The message bubble container should have a blue-ish background
    const content = screen.getByText('User message');
    const bubble = content.closest('[class*="rounded"]');
    expect(bubble).toBeTruthy();
    expect(bubble!.className).toMatch(/bg-blue/);
  });

  test('renders assistant message with gray background', () => {
    const msg = createMessage({ role: 'assistant', content: 'Assistant message' });
    render(<MessageBubble message={msg} isStreaming={false} />);

    const content = screen.getByText('Assistant message');
    const bubble = content.closest('[class*="rounded"]');
    expect(bubble).toBeTruthy();
    expect(bubble!.className).toMatch(/bg-gray/);
  });

  test('renders plain text without markdown transformations', () => {
    const msg = createMessage({
      role: 'user',
      content: 'Plain text with no **markdown**',
    });
    render(<MessageBubble message={msg} isStreaming={false} />);

    // User content should NOT be interpreted as markdown (sanitized)
    const content = screen.getByText(/Plain text/);
    expect(content).toBeInTheDocument();
  });

  test('renders artifact cards below message content', () => {
    const msg = createMessage({
      role: 'assistant',
      content: 'Here is the code:',
      artifacts: [
        { lang: 'typescript', content: 'const x: number = 1;' },
      ],
    });
    const { container } = render(
      <MessageBubble message={msg} isStreaming={false} />,
    );

    // Message content should be visible
    expect(screen.getByText(/Here is the code/)).toBeInTheDocument();

    // Artifact card should be present — look for language label
    expect(screen.getByText('TypeScript')).toBeInTheDocument();

    // Code should be visible in the artifact
    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
    expect(codeElement!.textContent).toContain('const x');
  });

  test('renders multiple artifact cards', () => {
    const msg = createMessage({
      role: 'assistant',
      content: 'Multiple code blocks:',
      artifacts: [
        { lang: 'typescript', content: 'const a = 1;' },
        { lang: 'python', content: 'print("hi")' },
      ],
    });
    render(<MessageBubble message={msg} isStreaming={false} />);

    // Both language labels should be visible
    expect(screen.getByText('TypeScript')).toBeInTheDocument();
    expect(screen.getByText('Python')).toBeInTheDocument();
  });

  test('does not render artifact section when artifacts array is empty', () => {
    const msg = createMessage({
      role: 'assistant',
      content: 'No artifacts here',
      artifacts: [],
    });
    const { container } = render(
      <MessageBubble message={msg} isStreaming={false} />,
    );

    // No artifact language labels should appear
    expect(screen.queryByText('TypeScript')).toBeNull();
    expect(screen.queryByText('Python')).toBeNull();
  });

  test('renders user message without artifact section even with artifacts', () => {
    const msg = createMessage({
      role: 'user',
      content: 'User message',
      artifacts: [{ lang: 'typescript', content: 'code' }],
    });
    const { container } = render(
      <MessageBubble message={msg} isStreaming={false} />,
    );

    // User messages should not show artifact cards (only assistant)
    expect(screen.queryByText('TypeScript')).toBeNull();
  });
});

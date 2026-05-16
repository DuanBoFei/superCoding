import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatInput } from '../ChatInput.js';

describe('ChatInput', () => {
  let onSend: ReturnType<typeof vi.fn>;
  let onAbort: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onSend = vi.fn();
    onAbort = vi.fn();
  });

  test('renders textarea with placeholder', () => {
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={false} />);
    const textarea = screen.getByPlaceholderText('输入消息...');
    expect(textarea).toBeInTheDocument();
  });

  test('renders 发送 button when not streaming', () => {
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={false} />);
    expect(screen.getByText('发送')).toBeInTheDocument();
    expect(screen.queryByText('中断')).not.toBeInTheDocument();
  });

  test('renders 中断 button when disabled (streaming)', () => {
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={true} />);
    expect(screen.getByText('中断')).toBeInTheDocument();
    expect(screen.queryByText('发送')).not.toBeInTheDocument();
  });

  test('does not submit empty message', async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={false} />);

    // Click send button with empty text → onSend not called
    const sendButton = screen.getByText('发送');
    await user.click(sendButton);

    expect(onSend).not.toHaveBeenCalled();
  });

  test('submits on Enter with text', async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={false} />);

    const textarea = screen.getByPlaceholderText('输入消息...');
    await user.type(textarea, 'Hello world');
    await user.keyboard('{Enter}');

    expect(onSend).toHaveBeenCalledWith('Hello world');
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  test('inserts newline on Shift+Enter', async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={false} />);

    const textarea = screen.getByPlaceholderText('输入消息...');
    await user.type(textarea, 'Line 1');
    // Simulate Shift+Enter
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    await user.type(textarea, 'Line 2');

    // Should not have submitted
    expect(onSend).not.toHaveBeenCalled();

    // Textarea should have newline content
    expect(textarea).toHaveValue('Line 1\nLine 2');
  });

  test('clears textarea after submit', async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={false} />);

    const textarea = screen.getByPlaceholderText('输入消息...');
    await user.type(textarea, 'Hello world');
    await user.keyboard('{Enter}');

    expect(onSend).toHaveBeenCalledWith('Hello world');
    expect(textarea).toHaveValue('');
  });

  test('disables send button when text is empty', () => {
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={false} />);

    const sendButton = screen.getByText('发送');
    expect(sendButton).toBeDisabled();
  });

  test('disables 中断 button when text is empty during streaming', () => {
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={true} />);

    // The abort button should be enabled even when text is empty
    // during streaming, so user can always abort
    const abortButton = screen.getByText('中断');
    expect(abortButton).not.toBeDisabled();
  });

  test('calls onAbort when 中断 button is clicked', async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={true} />);

    const abortButton = screen.getByText('中断');
    await user.click(abortButton);

    expect(onAbort).toHaveBeenCalledTimes(1);
  });

  test('textarea is readonly when disabled (streaming)', () => {
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={true} />);
    const textarea = screen.getByPlaceholderText('输入消息...');
    expect(textarea).toHaveAttribute('readonly');
  });

  test('trimmed empty text is not submitted', async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={onSend} onAbort={onAbort} disabled={false} />);

    const textarea = screen.getByPlaceholderText('输入消息...');
    await user.type(textarea, '   ');
    await user.keyboard('{Enter}');

    expect(onSend).not.toHaveBeenCalled();
  });
});

import { useState, useRef, type KeyboardEvent } from 'react';

export interface ChatInputProps {
  onSend: (text: string) => void;
  onAbort: () => void;
  disabled: boolean;
}

export function ChatInput({ onSend, onAbort, disabled }: ChatInputProps) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const trimmed = text.trim();
  const isEmpty = trimmed.length === 0;

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isEmpty && !disabled) {
        onSend(trimmed);
        setText('');
      }
    }
  }

  function handleSend() {
    if (!isEmpty && !disabled) {
      onSend(trimmed);
      setText('');
    }
  }

  return (
    <div className="border-t border-gray-200 bg-white p-4">
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          className="flex-1 resize-none rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-100"
          rows={2}
          placeholder="输入消息..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          readOnly={disabled}
          disabled={disabled}
        />

        {disabled ? (
          <button
            type="button"
            className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={onAbort}
          >
            中断
          </button>
        ) : (
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleSend}
            disabled={isEmpty}
          >
            发送
          </button>
        )}
      </div>
    </div>
  );
}

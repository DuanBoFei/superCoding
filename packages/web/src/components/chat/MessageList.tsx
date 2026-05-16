import { useEffect, useRef } from 'react';
import type { Message } from '@claude-web/shared';
import { MessageBubble } from './MessageBubble.js';

export interface MessageListProps {
  messages: Message[];
  isStreaming: boolean;
}

export function MessageList({ messages, isStreaming }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-gray-400 text-lg">开始对话吧</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6">
      {messages.map((msg, index) => {
        const isLastMessage = index === messages.length - 1;
        const isStreamingThis = isLastMessage && isStreaming && msg.role === 'assistant';

        return (
          <MessageBubble
            key={msg.id}
            message={msg}
            isStreaming={isStreamingThis}
          />
        );
      })}
      {/* Scroll sentinel */}
      <div ref={bottomRef} />
    </div>
  );
}

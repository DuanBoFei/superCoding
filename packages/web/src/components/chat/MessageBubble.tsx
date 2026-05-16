import type { Message } from '@claude-web/shared';
import { ArtifactCard } from '../artifact/ArtifactCard.js';

export interface MessageBubbleProps {
  message: Message;
  isStreaming: boolean;
}

/**
 * Simple regex-based markdown renderer.
 * Handles: code fences (```), bold (**), italic (*), inline code (`)
 * Only used for assistant-generated content, never user input.
 */
function renderMarkdown(content: string): string {
  // Split content into code-block and non-code-block segments
  const parts: { type: 'text' | 'code'; value: string; lang?: string }[] = [];
  const codeBlockRegex = /```(\w*)\n([\s\S]*?)```/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(content)) !== null) {
    // Text before this code block
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: content.slice(lastIndex, match.index) });
    }
    parts.push({ type: 'code', value: match[2], lang: match[1] || undefined });
    lastIndex = match.index + match[0].length;
  }

  // Remaining text after last code block
  if (lastIndex < content.length) {
    parts.push({ type: 'text', value: content.slice(lastIndex) });
  }

  // If no code blocks found, just process inline
  if (parts.length === 0) {
    parts.push({ type: 'text', value: content });
  }

  return parts
    .map((part) => {
      if (part.type === 'code') {
        const escaped = escapeHtml(part.value);
        return `<pre class="bg-gray-800 text-gray-100 rounded-lg p-4 my-2 overflow-x-auto text-sm"><code>${escaped}</code></pre>`;
      }

      // Process inline markdown for text parts
      let html = escapeHtml(part.value);

      // Bold: **text**
      html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

      // Italic: *text* (but not inside words and not already processed)
      html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

      // Inline code: `text`
      html = html.replace(/`(.+?)`/g, '<code class="bg-gray-200 text-red-600 rounded px-1 py-0.5 text-xs">$1</code>');

      return html;
    })
    .join('');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function MessageBubble({ message, isStreaming }: MessageBubbleProps) {
  const isUser = message.role === 'user';

  // User messages: plain text only (no markdown), assistant: render markdown
  const contentHtml = isUser
    ? escapeHtml(message.content)
    : renderMarkdown(message.content);

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      <div
        className={`max-w-[80%] rounded-lg px-4 py-2 ${
          isUser ? 'bg-blue-50 text-right' : 'bg-gray-50 text-left'
        }`}
      >
        {/* Role label */}
        <div className={`text-xs font-medium mb-1 ${isUser ? 'text-blue-600' : 'text-gray-500'}`}>
          {isUser ? 'You' : 'Assistant'}
        </div>

        {/* Content */}
        {isUser ? (
          <div className="text-sm text-gray-900 whitespace-pre-wrap">
            {message.content}
          </div>
        ) : (
          <>
            <div
              className="text-sm text-gray-900 whitespace-pre-wrap"
              dangerouslySetInnerHTML={{ __html: contentHtml }}
            />
            {isStreaming && (
              <span
                data-testid="streaming-cursor"
                className="inline-block text-gray-900"
                style={{
                  animation: 'blink 1s step-end infinite',
                }}
              >
                |
              </span>
            )}
          </>
        )}

        {/* Artifact cards */}
        {!isUser && message.artifacts && message.artifacts.length > 0 && (
          <div className="mt-3 space-y-2">
            {message.artifacts.map((artifact, idx) => (
              <ArtifactCard
                key={idx}
                lang={artifact.lang}
                content={artifact.content}
                isStreaming={false}
              />
            ))}
          </div>
        )}

        {/* Token usage */}
        {message.tokenUsage && (
          <div className="mt-1 text-xs text-gray-400">
            {message.tokenUsage.input} in / {message.tokenUsage.output} out
          </div>
        )}
      </div>
    </div>
  );
}

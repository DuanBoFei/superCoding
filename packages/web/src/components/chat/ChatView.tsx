import { useChatStore } from '../../stores/chatStore.js';
import { useModelStore } from '../../stores/modelStore.js';
import { useSessionStore } from '../../stores/sessionStore.js';
import { MessageList } from './MessageList.js';
import { ChatInput } from './ChatInput.js';
import { ModelSelector } from './ModelSelector.js';

export function ChatView() {
  const messages = useChatStore((s) => s.messages);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const error = useChatStore((s) => s.error);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const abortStream = useChatStore((s) => s.abortStream);
  const setError = useChatStore((s) => s.setError);
  const selectedModel = useModelStore((s) => s.selectedModel);
  const currentSessionId = useSessionStore((s) => s.currentSessionId);
  const newSession = useSessionStore((s) => s.newSession);

  async function handleSend(text: string) {
    // Auto-create a session if none is active
    let sessionId = currentSessionId;
    if (!sessionId) {
      await newSession();
      // After creating, get the new session ID from the store
      sessionId = useSessionStore.getState().currentSessionId;
    }
    if (sessionId) {
      sendMessage(text, selectedModel);
    }
  }

  function handleAbort() {
    abortStream();
  }

  function handleDismissError() {
    setError(null);
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-200">
        <ModelSelector />
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-center justify-between bg-red-50 border-b border-red-200 px-4 py-2">
          <div className="flex items-center gap-2">
            <span className="text-red-600 text-sm font-medium">Error</span>
            <span className="text-red-700 text-sm">{error}</span>
          </div>
          <button
            type="button"
            className="text-red-400 hover:text-red-600 transition-colors"
            onClick={handleDismissError}
            aria-label="关闭"
          >
            ×
          </button>
        </div>
      )}

      {/* Message list */}
      <MessageList messages={messages} isStreaming={isStreaming} />

      {/* Chat input */}
      <ChatInput
        onSend={handleSend}
        onAbort={handleAbort}
        disabled={isStreaming}
      />
    </div>
  );
}

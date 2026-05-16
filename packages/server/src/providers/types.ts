import type { SSEEvent } from '@claude-web/shared';

export interface ChatOptions {
  model: string;
  signal?: AbortSignal;
}

export interface ModelProvider {
  name: string;
  models: string[];
  chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<SSEEvent>;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

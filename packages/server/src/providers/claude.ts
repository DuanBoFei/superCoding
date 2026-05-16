import Anthropic from '@anthropic-ai/sdk';
import type { ModelProvider, ChatMessage, ChatOptions } from './types.js';
import type { SSEEvent } from '@claude-web/shared';

export class ClaudeProvider implements ModelProvider {
  name = 'anthropic';
  models = ['claude-sonnet-4-6', 'claude-opus-4-7'];
  private client: Anthropic;

  constructor(apiKey?: string) {
    const key = apiKey ?? process.env.CLAUDE_API_KEY;
    if (!key) throw new Error('CLAUDE_API_KEY is required');
    this.client = new Anthropic({ apiKey: key });
  }

  async *chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<SSEEvent> {
    // Convert our ChatMessage[] to Anthropic's message format
    const systemMessages = messages.filter(m => m.role === 'system');
    const nonSystemMessages = messages.filter(m => m.role !== 'system');

    const anthropicMessages = nonSystemMessages.map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    try {
      const stream = this.client.messages.stream({
        model: options.model,
        messages: anthropicMessages,
        system: systemMessages.map(m => m.content).join('\n\n') || undefined,
        max_tokens: 4096,
      }, {
        signal: options.signal,
      });

      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          yield { type: 'text_delta', content: event.delta.text };
        }
      }

      const finalMessage = await stream.finalMessage();
      const inputTokens = finalMessage.usage.input_tokens;
      const outputTokens = finalMessage.usage.output_tokens;

      yield { type: 'done', usage: { input: inputTokens, output: outputTokens } };
    } catch (err: any) {
      if (err.name === 'AbortError') {
        yield { type: 'done', usage: { input: 0, output: 0 } };
        return;
      }
      const status = err.status ?? 500;
      if (status === 401) {
        yield { type: 'error', message: 'Authentication failed. Check your API key.' };
      } else if (status === 429) {
        yield { type: 'error', message: 'Rate limit exceeded. Please try again later.' };
      } else {
        yield { type: 'error', message: err.message || 'Unknown error' };
      }
    }
  }
}

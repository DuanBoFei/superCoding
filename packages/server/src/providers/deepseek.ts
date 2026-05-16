import OpenAI from 'openai';
import type { ModelProvider, ChatMessage, ChatOptions } from './types.js';
import type { SSEEvent } from '@claude-web/shared';

export class DeepSeekProvider implements ModelProvider {
  name = 'deepseek';
  models = ['deepseek-v4-pro', 'deepseek-v4-flash'];
  private client: OpenAI;

  constructor(apiKey?: string) {
    const key = apiKey ?? process.env.DEEPSEEK_API_KEY;
    if (!key) throw new Error('DEEPSEEK_API_KEY is required');
    this.client = new OpenAI({
      apiKey: key,
      baseURL: 'https://api.deepseek.com/v1',
    });
  }

  async *chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<SSEEvent> {
    // Same implementation as OpenAIProvider since DeepSeek is OpenAI-compatible
    const openaiMessages = messages.map(m => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    }));

    try {
      const stream = await this.client.chat.completions.create({
        model: options.model,
        messages: openaiMessages as any,
        stream: true,
      }, {
        signal: options.signal,
      });

      let inputTokens = 0;
      let outputTokens = 0;

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta;
        if (delta?.content) {
          yield { type: 'text_delta', content: delta.content };
        }
        if (chunk.usage) {
          inputTokens = chunk.usage.prompt_tokens;
          outputTokens = chunk.usage.completion_tokens;
        }
      }

      yield { type: 'done', usage: { input: inputTokens, output: outputTokens } };
    } catch (err: any) {
      if (err.name === 'AbortError') {
        yield { type: 'done', usage: { input: 0, output: 0 } };
        return;
      }
      yield { type: 'error', message: err.message || 'Unknown error' };
    }
  }
}

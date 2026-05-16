import type { ModelProvider } from './types.js';
import { ClaudeProvider } from './claude.js';
import { OpenAIProvider } from './openai.js';
import { DeepSeekProvider } from './deepseek.js';

export class ModelRouter {
  private providers: Map<string, ModelProvider>;

  constructor() {
    this.providers = new Map();
    // Register default providers
    const claude = new ClaudeProvider();
    const openai = new OpenAIProvider();
    const deepseek = new DeepSeekProvider();

    for (const model of claude.models) {
      this.providers.set(model, claude);
    }
    for (const model of openai.models) {
      this.providers.set(model, openai);
    }
    for (const model of deepseek.models) {
      this.providers.set(model, deepseek);
    }
  }

  register(modelId: string, provider: ModelProvider): void {
    this.providers.set(modelId, provider);
  }

  route(modelId: string): ModelProvider {
    const provider = this.providers.get(modelId);
    if (!provider) {
      throw new Error(`Unknown model: ${modelId}`);
    }
    return provider;
  }
}

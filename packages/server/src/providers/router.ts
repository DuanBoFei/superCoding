import type { ModelProvider } from './types.js';
import { ClaudeProvider } from './claude.js';
import { OpenAIProvider } from './openai.js';
import { DeepSeekProvider } from './deepseek.js';

type ProviderFactory = () => ModelProvider;

// Map model IDs to their provider class (lazy — only instantiated on first use)
const MODEL_REGISTRY: Record<string, { factory: ProviderFactory; models: string[] }> = {
  anthropic: {
    factory: () => new ClaudeProvider(),
    models: ['claude-sonnet-4-6', 'claude-opus-4-7'],
  },
  openai: {
    factory: () => new OpenAIProvider(),
    models: ['gpt-4o'],
  },
  deepseek: {
    factory: () => new DeepSeekProvider(),
    models: ['deepseek-v4-pro', 'deepseek-v4-flash'],
  },
};

function getModelProviderMap(): Map<string, ProviderFactory> {
  const map = new Map<string, ProviderFactory>();
  for (const [, entry] of Object.entries(MODEL_REGISTRY)) {
    for (const model of entry.models) {
      map.set(model, entry.factory);
    }
  }
  return map;
}

export class ModelRouter {
  private providers: Map<string, ModelProvider> = new Map();
  private factories: Map<string, ProviderFactory>;

  constructor() {
    this.factories = getModelProviderMap();
  }

  register(modelId: string, provider: ModelProvider): void {
    this.providers.set(modelId, provider);
  }

  route(modelId: string): ModelProvider {
    // Return cached instance if already created
    const cached = this.providers.get(modelId);
    if (cached) return cached;

    // Lazy-create the provider on first use
    const factory = this.factories.get(modelId);
    if (!factory) {
      throw new Error(`Unknown model: ${modelId}`);
    }
    const provider = factory();
    // Cache all models from this provider
    for (const [mid, fac] of this.factories) {
      if (fac === factory) {
        this.providers.set(mid, provider);
      }
    }
    return provider;
  }
}

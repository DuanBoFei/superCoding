import { describe, test, expect, vi, beforeEach } from 'vitest';

// We need to mock the providers since they require API keys
vi.mock('../claude.js', () => ({
  ClaudeProvider: vi.fn().mockImplementation(() => ({
    name: 'anthropic',
    models: ['claude-sonnet-4-6', 'claude-opus-4-7'],
  })),
}));

vi.mock('../openai.js', () => ({
  OpenAIProvider: vi.fn().mockImplementation(() => ({
    name: 'openai',
    models: ['gpt-4o'],
  })),
}));

vi.mock('../deepseek.js', () => ({
  DeepSeekProvider: vi.fn().mockImplementation(() => ({
    name: 'deepseek',
    models: ['deepseek-v4-pro', 'deepseek-v4-flash'],
  })),
}));

import { ModelRouter } from '../router.js';

// Test 1: Route returns correct provider
test('ModelRouter.route returns correct provider', () => {
  const router = new ModelRouter();
  expect(router.route('gpt-4o').name).toBe('openai');
  expect(router.route('claude-sonnet-4-6').name).toBe('anthropic');
  expect(router.route('deepseek-v4-pro').name).toBe('deepseek');
});

// Test 2: Route throws for unknown model
test('ModelRouter.route throws for unknown model', () => {
  const router = new ModelRouter();
  expect(() => router.route('unknown-model')).toThrow('Unknown model');
});

// Test 3: Register allows custom model
test('ModelRouter.register adds new model mapping', () => {
  const router = new ModelRouter();
  const mockProvider: any = { name: 'custom', models: ['custom-model'] };
  router.register('custom-model', mockProvider);
  expect(router.route('custom-model').name).toBe('custom');
});

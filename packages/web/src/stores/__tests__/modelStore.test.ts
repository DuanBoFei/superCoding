import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { useModelStore } from '../modelStore.js';
import type { ModelInfo } from '@claude-web/shared';

describe('modelStore', () => {
  beforeEach(() => {
    // Reset store state before each test
    useModelStore.setState({
      availableModels: [],
      selectedModel: 'claude-sonnet-4-6',
      isLoading: false,
    });
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('modelStore initializes with default model', () => {
    const { selectedModel } = useModelStore.getState();
    expect(selectedModel).toBe('claude-sonnet-4-6');
  });

  test('modelStore initializes with empty availableModels', () => {
    const { availableModels } = useModelStore.getState();
    expect(availableModels).toEqual([]);
  });

  test('modelStore initializes with isLoading false', () => {
    const { isLoading } = useModelStore.getState();
    expect(isLoading).toBe(false);
  });

  test('modelStore.setModel updates selectedModel', () => {
    useModelStore.getState().setModel('gpt-4o');
    expect(useModelStore.getState().selectedModel).toBe('gpt-4o');
  });

  test('modelStore.setModel accepts valid model IDs', () => {
    const models = ['claude-sonnet-4-6', 'claude-opus-4-7', 'gpt-4o', 'deepseek-v3'];

    for (const id of models) {
      useModelStore.getState().setModel(id);
      expect(useModelStore.getState().selectedModel).toBe(id);
    }
  });

  test('modelStore.fetchModels populates availableModels from API', async () => {
    const mockModels: ModelInfo[] = [
      { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'anthropic' },
      { id: 'gpt-4o', name: 'GPT-4o', provider: 'openai' },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: mockModels }), { status: 200 }),
      ),
    );

    await useModelStore.getState().fetchModels();

    const state = useModelStore.getState();
    expect(state.availableModels).toEqual(mockModels);
    expect(state.isLoading).toBe(false);
  });

  test('modelStore.fetchModels sets selectedModel to first model when empty', async () => {
    const mockModels: ModelInfo[] = [
      { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'anthropic' },
      { id: 'gpt-4o', name: 'GPT-4o', provider: 'openai' },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: mockModels }), { status: 200 }),
      ),
    );

    // Clear the selected model
    useModelStore.setState({ availableModels: [], selectedModel: '' });

    await useModelStore.getState().fetchModels();

    const state = useModelStore.getState();
    expect(state.selectedModel).toBe('claude-sonnet-4-6');
  });

  test('modelStore.fetchModels does not overwrite selectedModel if already set', async () => {
    const mockModels: ModelInfo[] = [
      { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'anthropic' },
      { id: 'gpt-4o', name: 'GPT-4o', provider: 'openai' },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: mockModels }), { status: 200 }),
      ),
    );

    // Set a specific model
    useModelStore.setState({ selectedModel: 'gpt-4o', availableModels: [] });

    await useModelStore.getState().fetchModels();

    // selectedModel should remain gpt-4o since it was already set
    expect(useModelStore.getState().selectedModel).toBe('gpt-4o');
  });

  test('modelStore.fetchModels sets isLoading during fetch', async () => {
    const mockModels: ModelInfo[] = [
      { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'anthropic' },
    ];

    let resolveFetch!: (value: Response) => void;
    const fetchPromise = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });

    vi.stubGlobal('fetch', vi.fn().mockReturnValue(fetchPromise));

    const fetchPromise2 = useModelStore.getState().fetchModels();

    // Should be loading while fetch is in flight
    expect(useModelStore.getState().isLoading).toBe(true);

    resolveFetch(new Response(JSON.stringify({ data: mockModels }), { status: 200 }));

    await fetchPromise2;

    expect(useModelStore.getState().isLoading).toBe(false);
  });

  test('modelStore.fetchModels with empty availableModels returns empty and stays loading=false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: [] }), { status: 200 }),
      ),
    );

    await useModelStore.getState().fetchModels();

    expect(useModelStore.getState().availableModels).toEqual([]);
    expect(useModelStore.getState().isLoading).toBe(false);
  });
});

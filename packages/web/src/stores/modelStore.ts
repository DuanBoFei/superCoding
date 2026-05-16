import { create } from 'zustand';
import type { ModelInfo } from '@claude-web/shared';
import { fetchModels as fetchModelsApi } from '../lib/api.js';

interface ModelState {
  availableModels: ModelInfo[];
  selectedModel: string;
  isLoading: boolean;

  fetchModels: () => Promise<void>;
  setModel: (modelId: string) => void;
}

export const useModelStore = create<ModelState>((set, get) => ({
  availableModels: [],
  selectedModel: 'claude-sonnet-4-6',
  isLoading: false,

  setModel: (modelId: string) => {
    set({ selectedModel: modelId });
  },

  fetchModels: async () => {
    const { availableModels } = get();

    // Dedup: if already fetched, skip
    if (availableModels.length > 0) return;

    set({ isLoading: true });

    try {
      const models = await fetchModelsApi();
      const currentSelected = get().selectedModel;

      set({
        availableModels: models,
        isLoading: false,
        // Set selectedModel to first model if not already set
        selectedModel: currentSelected || (models.length > 0 ? models[0].id : 'claude-sonnet-4-6'),
      });
    } catch {
      set({ isLoading: false });
    }
  },
}));

import { useState, useEffect, useRef, useCallback } from 'react';
import { useModelStore } from '../../stores/modelStore.js';

/**
 * Maps provider IDs to human-readable provider group labels.
 */
const PROVIDER_LABELS: Record<string, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
};

/**
 * Group models by provider for dropdown rendering.
 * Preserves insertion order of providers.
 */
function groupByProvider(models: { id: string; name: string; provider: string }[]) {
  const groups: { provider: string; models: typeof models }[] = [];
  const seen = new Set<string>();

  for (const m of models) {
    if (!seen.has(m.provider)) {
      seen.add(m.provider);
      groups.push({ provider: m.provider, models: [] });
    }
    groups.find((g) => g.provider === m.provider)!.models.push(m);
  }

  return groups;
}

export function ModelSelector() {
  const availableModels = useModelStore((s) => s.availableModels);
  const selectedModel = useModelStore((s) => s.selectedModel);
  const fetchModels = useModelStore((s) => s.fetchModels);
  const setModel = useModelStore((s) => s.setModel);

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const focusedIndexRef = useRef(-1);

  // Fetch models on mount
  useEffect(() => {
    fetchModels();
  }, [fetchModels]);

  // Click outside handler
  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
      setIsOpen(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen, handleClickOutside]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) {
      focusedIndexRef.current = -1;
    }
  }, [isOpen]);

  const selectedName = availableModels.find((m) => m.id === selectedModel)?.name ?? selectedModel;

  const grouped = groupByProvider(availableModels);

  // Build a flat list of focusable items for keyboard nav:
  // Headers are skipped in focus rotation.
  const focusableItems: { type: 'header' | 'model'; id?: string; index: number }[] = [];
  for (const group of grouped) {
    focusableItems.push({ type: 'header', index: focusableItems.length });
    for (const m of group.models) {
      focusableItems.push({ type: 'model', id: m.id, index: focusableItems.length });
    }
  }

  function handleSelect(modelId: string) {
    setModel(modelId);
    setIsOpen(false);
    focusedIndexRef.current = -1;
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!isOpen) return;

    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        // Move focus forward, skipping headers
        let next = focusedIndexRef.current + 1;
        while (next < focusableItems.length && focusableItems[next].type === 'header') {
          next++;
        }
        if (next < focusableItems.length) {
          focusedIndexRef.current = next;
        }
        // Scroll focused item into view
        const el = listRef.current?.children[focusedIndexRef.current] as HTMLElement | undefined;
        el?.focus();
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        let prev = focusedIndexRef.current - 1;
        while (prev >= 0 && focusableItems[prev].type === 'header') {
          prev--;
        }
        if (prev >= 0) {
          focusedIndexRef.current = prev;
        }
        const el = listRef.current?.children[focusedIndexRef.current] as HTMLElement | undefined;
        el?.focus();
        break;
      }
      case 'Enter': {
        e.preventDefault();
        if (focusedIndexRef.current >= 0 && focusedIndexRef.current < focusableItems.length) {
          const item = focusableItems[focusedIndexRef.current];
          if (item.type === 'model' && item.id) {
            handleSelect(item.id);
          }
        }
        break;
      }
      case 'Escape': {
        e.preventDefault();
        setIsOpen(false);
        focusedIndexRef.current = -1;
        break;
      }
    }
  }

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      {/* Trigger button */}
      <button
        type="button"
        className="flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="truncate max-w-[160px]">{selectedName}</span>
        <svg
          className={`h-4 w-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div
          ref={listRef}
          role="listbox"
          className="absolute left-0 top-full mt-1 w-64 bg-white border border-gray-200 rounded-lg shadow-lg z-20 py-1 max-h-72 overflow-y-auto"
        >
          {grouped.map((group) => (
            <div key={group.provider} role="group" aria-label={PROVIDER_LABELS[group.provider] ?? group.provider}>
              {/* Provider header */}
              <div className="px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                {PROVIDER_LABELS[group.provider] ?? group.provider}
              </div>

              {/* Models in group */}
              {group.models.map((m) => {
                const isSelected = m.id === selectedModel;
                return (
                  <div
                    key={m.id}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={-1}
                    className={`flex items-center justify-between px-3 py-1.5 text-sm cursor-pointer hover:bg-gray-50 transition-colors ${
                      isSelected ? 'bg-blue-50 text-blue-700' : 'text-gray-700'
                    }`}
                    onClick={() => handleSelect(m.id)}
                    onMouseEnter={() => {
                      // Find the index of this model in focusableItems
                      const idx = focusableItems.findIndex(
                        (item) => item.type === 'model' && item.id === m.id,
                      );
                      if (idx >= 0) focusedIndexRef.current = idx;
                    }}
                  >
                    <span className="truncate">{m.name}</span>
                    {isSelected && (
                      <svg className="h-4 w-4 text-blue-600 flex-shrink-0 ml-2" fill="currentColor" viewBox="0 0 24 24">
                        <path
                          fillRule="evenodd"
                          d="M20.707 5.293a1 1 0 0 1 0 1.414l-11 11a1 1 0 0 1-1.414 0l-5-5a1 1 0 1 1 1.414-1.414L9 15.586 19.293 5.293a1 1 0 0 1 1.414 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ModelInfo } from '@claude-web/shared';

// ============================================================
// Mock modelStore — mirror the ChatView test pattern
// ============================================================
let mockStoreState: {
  availableModels: ModelInfo[];
  selectedModel: string;
  isLoading: boolean;
  fetchModels: ReturnType<typeof vi.fn>;
  setModel: ReturnType<typeof vi.fn>;
};

vi.mock('../../../stores/modelStore.js', () => ({
  useModelStore: (selector?: (state: typeof mockStoreState) => unknown) => {
    if (selector) return selector(mockStoreState);
    return mockStoreState;
  },
}));

// Dynamic import so the mock is set up before the module loads
const ModelSelectorModule = await import('../ModelSelector.js');
const { ModelSelector } = ModelSelectorModule;

const defaultModels: ModelInfo[] = [
  { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'anthropic' },
  { id: 'claude-opus-4-7', name: 'Claude Opus 4.7', provider: 'anthropic' },
  { id: 'gpt-4o', name: 'GPT-4o', provider: 'openai' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', provider: 'deepseek' },
];

describe('ModelSelector', () => {
  beforeEach(() => {
    mockStoreState = {
      availableModels: defaultModels,
      selectedModel: 'claude-sonnet-4-6',
      isLoading: false,
      fetchModels: vi.fn().mockResolvedValue(undefined),
      setModel: vi.fn(),
    };
  });

  test('ModelSelector shows current model name', () => {
    render(<ModelSelector />);
    expect(screen.getByText('Claude Sonnet 4.6')).toBeInTheDocument();
  });

  test('ModelSelector shows different model name when selectedModel changes', () => {
    mockStoreState.selectedModel = 'gpt-4o';

    render(<ModelSelector />);
    expect(screen.getByText('GPT-4o')).toBeInTheDocument();
  });

  test('ModelSelector calls fetchModels on mount', () => {
    render(<ModelSelector />);
    expect(mockStoreState.fetchModels).toHaveBeenCalledTimes(1);
  });

  test('ModelSelector renders the dropdown trigger button', () => {
    render(<ModelSelector />);

    const button = screen.getByRole('button');
    expect(button).toBeInTheDocument();
  });

  test('ModelSelector dropdown shows models grouped by provider when clicked', async () => {
    const user = userEvent.setup();

    render(<ModelSelector />);

    const button = screen.getByRole('button');
    await user.click(button);

    // Provider headers should appear
    await waitFor(() => {
      expect(screen.getByText('Anthropic')).toBeInTheDocument();
    });
    expect(screen.getByText('OpenAI')).toBeInTheDocument();
    expect(screen.getByText('DeepSeek')).toBeInTheDocument();
  });

  test('ModelSelector dropdown shows all 5 models when opened', async () => {
    const user = userEvent.setup();

    render(<ModelSelector />);

    const button = screen.getByRole('button');
    await user.click(button);

    // Use getByRole('option') to avoid ambiguity with trigger button text
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Claude Sonnet 4.6' })).toBeInTheDocument();
    });
    expect(screen.getByRole('option', { name: 'Claude Opus 4.7' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'GPT-4o' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'DeepSeek V4 Pro' })).toBeInTheDocument();
  });

  test('ModelSelector selecting a model calls setModel', async () => {
    const user = userEvent.setup();

    render(<ModelSelector />);

    // Open dropdown
    const button = screen.getByRole('button');
    await user.click(button);

    // Wait for dropdown to appear
    await waitFor(() => {
      expect(screen.getByText('GPT-4o')).toBeInTheDocument();
    });

    // Click on GPT-4o
    await user.click(screen.getByText('GPT-4o'));

    expect(mockStoreState.setModel).toHaveBeenCalledWith('gpt-4o');
  });

  test('ModelSelector selecting a model closes the dropdown', async () => {
    const user = userEvent.setup();

    render(<ModelSelector />);

    // Open dropdown
    const button = screen.getByRole('button');
    await user.click(button);

    // Wait for it to open
    await waitFor(() => {
      expect(screen.getByText('GPT-4o')).toBeInTheDocument();
    });

    // Click GPT-4o
    await user.click(screen.getByText('GPT-4o'));

    // Dropdown should close — provider headers should no longer be visible
    await waitFor(() => {
      expect(screen.queryByText('OpenAI')).not.toBeInTheDocument();
    });
  });

  test('ModelSelector clicking outside closes dropdown', async () => {
    const user = userEvent.setup();

    render(
      <div>
        <ModelSelector />
        <button data-testid="outside">Outside</button>
      </div>,
    );

    // Open dropdown - use aria-haspopup to target the selector button specifically
    const selectorButton = screen.getByRole('button', { expanded: false });
    await user.click(selectorButton);

    // Wait for dropdown to open
    await waitFor(() => {
      expect(screen.getByText('GPT-4o')).toBeInTheDocument();
    });

    // Click outside
    await user.click(screen.getByTestId('outside'));

    // Dropdown should close
    await waitFor(() => {
      expect(screen.queryByText('OpenAI')).not.toBeInTheDocument();
    });
  });

  test('ModelSelector toggles dropdown on repeated button clicks', async () => {
    const user = userEvent.setup();

    render(<ModelSelector />);

    const button = screen.getByRole('button');

    // Open
    await user.click(button);
    await waitFor(() => {
      expect(screen.getByText('GPT-4o')).toBeInTheDocument();
    });

    // Close
    await user.click(button);
    await waitFor(() => {
      expect(screen.queryByText('GPT-4o')).not.toBeInTheDocument();
    });

    // Open again
    await user.click(button);
    await waitFor(() => {
      expect(screen.getByText('GPT-4o')).toBeInTheDocument();
    });
  });

  test('ModelSelector Escape key closes dropdown', async () => {
    const user = userEvent.setup();

    render(<ModelSelector />);

    const button = screen.getByRole('button');
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByText('GPT-4o')).toBeInTheDocument();
    });

    // Press Escape
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByText('OpenAI')).not.toBeInTheDocument();
    });
  });

  test('ModelSelector keyboard navigation with Arrow keys and Enter selects model', async () => {
    const user = userEvent.setup();

    render(<ModelSelector />);

    const button = screen.getByRole('button');
    button.focus();
    await user.keyboard('{Enter}');

    // Dropdown should open
    await waitFor(() => {
      expect(screen.getByText('GPT-4o')).toBeInTheDocument();
    });

    // Arrow down to navigate to GPT-4o (skips 2 headers + 2 models)
    // Order: [header] [claude-sonnet] [claude-opus] [header] [gpt-4o] [header] [deepseek]
    // Starting at -1, ArrowDown skips header -> claude-sonnet
    // ArrowDown -> claude-opus
    // ArrowDown -> skips header -> gpt-4o
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{ArrowDown}');
    // Now on GPT-4o
    await user.keyboard('{Enter}');

    expect(mockStoreState.setModel).toHaveBeenCalledWith('gpt-4o');
  });
});

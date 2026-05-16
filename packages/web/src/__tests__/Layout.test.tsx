import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Layout } from '../components/layout/Layout.js';
import { Sidebar } from '../components/layout/Sidebar.js';

// Mock sessionStore to prevent fetchSessions() side effects in Layout tests
vi.mock('../stores/sessionStore.js', () => ({
  useSessionStore: (selector?: (state: Record<string, unknown>) => unknown) => {
    const mockState = {
      sessions: [],
      currentSessionId: null,
      isLoading: false,
      fetchSessions: vi.fn().mockResolvedValue(undefined),
      newSession: vi.fn().mockResolvedValue(undefined),
      switchSession: vi.fn().mockResolvedValue(undefined),
      deleteSession: vi.fn().mockResolvedValue(undefined),
    };
    if (selector) return selector(mockState);
    return mockState;
  },
}));

// Mock projectStore to prevent fetchProjects() side effects when Sidebar renders ProjectSidebar
vi.mock('../stores/projectStore.js', () => ({
  useProjectStore: (selector?: (state: Record<string, unknown>) => unknown) => {
    const mockState = {
      projects: [],
      currentProject: null,
      isLoading: false,
      fetchProjects: vi.fn().mockResolvedValue(undefined),
      createProject: vi.fn().mockResolvedValue(undefined),
      openProject: vi.fn().mockResolvedValue(undefined),
      uploadFile: vi.fn().mockResolvedValue(undefined),
      deleteFile: vi.fn().mockResolvedValue(undefined),
    };
    if (selector) return selector(mockState);
    return mockState;
  },
}));

describe('Layout', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  test('renders sidebar and main content area', () => {
    render(
      <Layout>
        <div data-testid="content">Test Content</div>
      </Layout>
    );
    expect(screen.getByRole('complementary')).toBeInTheDocument();
    expect(screen.getByTestId('content')).toBeInTheDocument();
  });

  test('sidebar has fixed width class for desktop', () => {
    render(
      <Layout>
        <div>content</div>
      </Layout>
    );
    const sidebar = screen.getByRole('complementary');
    expect(sidebar).toHaveClass('w-[280px]');
  });
});

describe('Sidebar', () => {
  test('renders new chat button and sections', () => {
    render(<Sidebar />);
    expect(screen.getByText('新对话')).toBeInTheDocument();
    expect(screen.getByText('Sessions')).toBeInTheDocument();
    expect(screen.getByText('Projects')).toBeInTheDocument();
  });
});

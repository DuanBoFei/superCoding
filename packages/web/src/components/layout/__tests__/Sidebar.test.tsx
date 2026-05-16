import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Sidebar } from '../Sidebar.js';
import { useSessionStore } from '../../../stores/sessionStore.js';
import { useProjectStore } from '../../../stores/projectStore.js';
import type { Session } from '@claude-web/shared';

const mockSession1: Session = {
  id: 's1',
  title: 'First Chat',
  projectId: null,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(), // 1 hour ago
};

const mockSession2: Session = {
  id: 's2',
  title: 'Second Chat',
  projectId: 'p1',
  createdAt: '2025-01-01T01:00:00.000Z',
  updatedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 min ago
};

const mockSession3: Session = {
  id: 's3',
  title: 'Third Chat',
  projectId: null,
  createdAt: '2025-01-01T02:00:00.000Z',
  updatedAt: new Date(Date.now() - 30 * 1000).toISOString(), // 30 seconds ago
};

describe('Sidebar', () => {
  beforeEach(() => {
    // Reset session store to initial state and mock actions
    useSessionStore.setState({
      sessions: [],
      currentSessionId: null,
      currentProjectId: null,
      isLoading: false,
    });
    // Replace async actions with mocks so useEffect doesn't trigger real API calls
    useSessionStore.setState({
      fetchSessions: vi.fn(),
      newSession: vi.fn(),
      switchSession: vi.fn(),
      deleteSession: vi.fn(),
    } as any);
    // Mock projectStore actions - ProjectSidebar calls fetchProjects on mount
    useProjectStore.setState({
      projects: [],
      currentProject: null,
      isLoading: false,
      fetchProjects: vi.fn(),
      createProject: vi.fn(),
      openProject: vi.fn(),
      uploadFile: vi.fn(),
      deleteFile: vi.fn(),
    } as any);
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // ---- Basic rendering (keep Layout.test.tsx compatibility) ----

  test('renders new chat button and section headers', () => {
    render(<Sidebar />);
    expect(screen.getByText('新对话')).toBeInTheDocument();
    expect(screen.getByText('Sessions')).toBeInTheDocument();
    expect(screen.getByText('Projects')).toBeInTheDocument();
  });

  test('renders with correct aside role and width class', () => {
    render(<Sidebar />);
    const aside = screen.getByRole('complementary');
    expect(aside).toBeInTheDocument();
    expect(aside).toHaveClass('w-[280px]');
  });

  // ---- Empty state ----

  test('renders empty sessions placeholder when no sessions', () => {
    useSessionStore.setState({ sessions: [], isLoading: false });
    render(<Sidebar />);
    expect(screen.getByText('暂无会话')).toBeInTheDocument();
  });

  // ---- Loading state ----

  test('renders loading text when isLoading is true', () => {
    useSessionStore.setState({ sessions: [], isLoading: true });
    render(<Sidebar />);
    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  // ---- Session list rendering ----

  test('renders session list with titles', () => {
    useSessionStore.setState({
      sessions: [mockSession1, mockSession2, mockSession3],
      isLoading: false,
    });
    render(<Sidebar />);
    expect(screen.getByText('First Chat')).toBeInTheDocument();
    expect(screen.getByText('Second Chat')).toBeInTheDocument();
    expect(screen.getByText('Third Chat')).toBeInTheDocument();
  });

  test('highlights current session with bg-blue-100 class', () => {
    useSessionStore.setState({
      sessions: [mockSession1, mockSession2],
      currentSessionId: 's2',
      isLoading: false,
    });
    render(<Sidebar />);

    // Navigate to the clickable row div (truncate > flex-1 > clickable row)
    const truncateDiv2 = screen.getByText('Second Chat').closest('div');
    const session2Row = truncateDiv2?.parentElement?.parentElement;
    expect(session2Row?.className).toContain('bg-blue-100');

    const truncateDiv1 = screen.getByText('First Chat').closest('div');
    const session1Row = truncateDiv1?.parentElement?.parentElement;
    expect(session1Row?.className).not.toContain('bg-blue-100');
  });

  test('renders delete buttons for each session', () => {
    useSessionStore.setState({
      sessions: [mockSession1, mockSession2],
      isLoading: false,
    });
    render(<Sidebar />);

    // Each session should have a delete button (×)
    const deleteButtons = screen.getAllByTitle('删除');
    expect(deleteButtons).toHaveLength(2);
  });

  test('renders time information for each session', () => {
    useSessionStore.setState({
      sessions: [mockSession1, mockSession2],
      isLoading: false,
    });
    render(<Sidebar />);

    // Should show relative time strings (not verifying exact text since it depends on clock)
    expect(screen.getByText(/小时前/)).toBeInTheDocument();
    expect(screen.getByText(/分钟前/)).toBeInTheDocument();
  });

  // ---- Interaction: newSession ----

  test('clicking 新对话 button calls newSession', async () => {
    const newSessionMock = vi.fn();
    useSessionStore.setState({ newSession: newSessionMock } as any);

    const user = userEvent.setup();
    render(<Sidebar />);

    await user.click(screen.getByText('新对话'));

    expect(newSessionMock).toHaveBeenCalledTimes(1);
  });

  // ---- Interaction: switchSession ----

  test('clicking session row calls switchSession', async () => {
    const switchSessionMock = vi.fn();
    useSessionStore.setState({
      sessions: [mockSession1],
      isLoading: false,
      switchSession: switchSessionMock,
    } as any);

    const user = userEvent.setup();
    render(<Sidebar />);

    // Click on the session title or its container
    const sessionElement = screen.getByText('First Chat');
    await user.click(sessionElement);

    expect(switchSessionMock).toHaveBeenCalledWith('s1');
  });

  // ---- Interaction: deleteSession ----

  test('clicking delete button calls deleteSession', async () => {
    const deleteSessionMock = vi.fn();
    useSessionStore.setState({
      sessions: [mockSession1],
      isLoading: false,
      deleteSession: deleteSessionMock,
    } as any);

    const user = userEvent.setup();
    render(<Sidebar />);

    await user.click(screen.getByTitle('删除'));

    expect(deleteSessionMock).toHaveBeenCalledWith('s1');
  });

  test('delete button does not trigger switchSession', async () => {
    const switchSessionMock = vi.fn();
    const deleteSessionMock = vi.fn();
    useSessionStore.setState({
      sessions: [mockSession1],
      isLoading: false,
      switchSession: switchSessionMock,
      deleteSession: deleteSessionMock,
    } as any);

    const user = userEvent.setup();
    render(<Sidebar />);

    await user.click(screen.getByTitle('删除'));

    expect(deleteSessionMock).toHaveBeenCalledWith('s1');
    expect(switchSessionMock).not.toHaveBeenCalled();
  });

  // ---- Projects section ----

  test('renders projects section with placeholder', () => {
    render(<Sidebar />);
    expect(screen.getByText('暂无项目')).toBeInTheDocument();
  });
});

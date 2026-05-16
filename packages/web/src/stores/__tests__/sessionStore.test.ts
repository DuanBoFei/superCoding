import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSessionStore } from '../sessionStore.js';
import { useChatStore } from '../chatStore.js';
import type { Session, Message } from '@claude-web/shared';

/**
 * Helper to create a mock fetch that returns a JSON response wrapped in { data }.
 */
function mockFetchJson<T>(data: T, status = 200): ReturnType<typeof vi.fn> {
  return vi.fn().mockResolvedValue({
    ok: true,
    status,
    json: () => Promise.resolve({ data }),
  });
}

/** Helper to create a fetch mock that returns an empty 204 response. */
function mockFetchEmpty(status = 204): ReturnType<typeof vi.fn> {
  return vi.fn().mockResolvedValue({
    ok: true,
    status,
    json: () => Promise.resolve(null),
  });
}

const mockSession: Session = {
  id: 's1',
  title: 'New Chat',
  projectId: null,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
};

const mockSession2: Session = {
  id: 's2',
  title: 'Project Chat',
  projectId: 'p1',
  createdAt: '2025-01-01T01:00:00.000Z',
  updatedAt: '2025-01-01T01:00:00.000Z',
};

const mockSession3: Session = {
  id: 's3',
  title: 'Another Chat',
  projectId: null,
  createdAt: '2025-01-01T02:00:00.000Z',
  updatedAt: '2025-01-01T02:00:00.000Z',
};

const mockMessages: Message[] = [
  {
    id: 'msg-1',
    sessionId: 's1',
    role: 'user',
    content: 'Hello',
    artifacts: [],
    tokenUsage: null,
    createdAt: '2025-01-01T00:00:01.000Z',
  },
  {
    id: 'msg-2',
    sessionId: 's1',
    role: 'assistant',
    content: 'Hi there!',
    artifacts: [],
    tokenUsage: { input: 5, output: 3 },
    createdAt: '2025-01-01T00:00:02.000Z',
  },
];

describe('sessionStore', () => {
  beforeEach(() => {
    // Reset both stores to initial state
    useSessionStore.setState({
      sessions: [],
      currentSessionId: null,
      currentProjectId: null,
      isLoading: false,
    });
    useChatStore.setState({
      messages: [],
      isStreaming: false,
      error: null,
      currentSessionId: null,
      _streamReader: null,
    });
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // ---- Initial state ----

  test('initial state: empty sessions, no current session', () => {
    const state = useSessionStore.getState();
    expect(state.sessions).toEqual([]);
    expect(state.currentSessionId).toBeNull();
    expect(state.currentProjectId).toBeNull();
    expect(state.isLoading).toBe(false);
  });

  // ---- newSession ----

  test('newSession creates session and sets as current', async () => {
    vi.stubGlobal('fetch', mockFetchJson(mockSession, 201));

    await useSessionStore.getState().newSession();

    const state = useSessionStore.getState();
    expect(state.currentSessionId).toBe('s1');
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0]).toMatchObject({ id: 's1', title: 'New Chat' });
    expect(state.currentProjectId).toBeNull();
  });

  test('newSession with projectId sets currentProjectId', async () => {
    const sessionWithProject = { ...mockSession2, projectId: 'p1' };
    vi.stubGlobal('fetch', mockFetchJson(sessionWithProject, 201));

    await useSessionStore.getState().newSession('p1');

    const state = useSessionStore.getState();
    expect(state.currentSessionId).toBe('s2');
    expect(state.currentProjectId).toBe('p1');
  });

  test('newSession calls clearMessages on chatStore', async () => {
    // Pre-populate chatStore with some messages
    useChatStore.setState({
      messages: [
        {
          id: 'old-msg',
          sessionId: 'old-s',
          role: 'user',
          content: 'old',
          artifacts: [],
          tokenUsage: null,
          createdAt: new Date().toISOString(),
        },
      ],
      currentSessionId: 'old-s',
    });

    vi.stubGlobal('fetch', mockFetchJson(mockSession, 201));

    await useSessionStore.getState().newSession();

    const chatState = useChatStore.getState();
    expect(chatState.messages).toEqual([]);
  });

  test('newSession posts with correct body', async () => {
    const fetchMock = mockFetchJson(mockSession, 201);
    vi.stubGlobal('fetch', fetchMock);

    await useSessionStore.getState().newSession();

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/sessions',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
    );
  });

  test('newSession with projectId sends projectId in body', async () => {
    const sessionWithProject = { ...mockSession2, projectId: 'p1' };
    const fetchMock = mockFetchJson(sessionWithProject, 201);
    vi.stubGlobal('fetch', fetchMock);

    await useSessionStore.getState().newSession('p1');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/sessions',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: 'p1' }),
      }),
    );
  });

  // ---- switchSession ----

  test('switchSession loads messages into chatStore', async () => {
    const sessionWithMessages = { ...mockSession, messages: mockMessages };
    vi.stubGlobal('fetch', mockFetchJson(sessionWithMessages));

    await useSessionStore.getState().switchSession('s1');

    const state = useSessionStore.getState();
    expect(state.currentSessionId).toBe('s1');
    expect(state.currentProjectId).toBeNull();

    const chatState = useChatStore.getState();
    expect(chatState.messages).toHaveLength(2);
    expect(chatState.messages[0]).toMatchObject({ role: 'user', content: 'Hello' });
    expect(chatState.messages[1]).toMatchObject({ role: 'assistant', content: 'Hi there!' });
    expect(chatState.currentSessionId).toBe('s1');
  });

  test('switchSession unsets currentProjectId', async () => {
    // Simulate being in a project session first
    useSessionStore.setState({
      currentSessionId: 's2',
      currentProjectId: 'p1',
    });

    const sessionWithMessages = { ...mockSession, messages: mockMessages };
    vi.stubGlobal('fetch', mockFetchJson(sessionWithMessages));

    await useSessionStore.getState().switchSession('s1');

    expect(useSessionStore.getState().currentProjectId).toBeNull();
  });

  test('switchSession fetches the correct URL', async () => {
    const sessionWithMessages = { ...mockSession, messages: mockMessages };
    const fetchMock = mockFetchJson(sessionWithMessages);
    vi.stubGlobal('fetch', fetchMock);

    await useSessionStore.getState().switchSession('s1');

    expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s1');
  });

  // ---- deleteSession ----

  test('deleteSession removes session from list', async () => {
    // Pre-populate sessions
    useSessionStore.setState({
      sessions: [mockSession, mockSession2, mockSession3],
      currentSessionId: 's3',
    });

    vi.stubGlobal('fetch', mockFetchEmpty(204));

    await useSessionStore.getState().deleteSession('s2');

    const state = useSessionStore.getState();
    expect(state.sessions).toHaveLength(2);
    expect(state.sessions.map((s) => s.id)).toEqual(['s1', 's3']);
    expect(state.currentSessionId).toBe('s3'); // Not current, stays unchanged
  });

  test('deleteSession when deleting current session switches to next available', async () => {
    useSessionStore.setState({
      sessions: [mockSession, mockSession2, mockSession3],
      currentSessionId: 's1',
    });

    vi.stubGlobal('fetch', mockFetchEmpty(204));

    await useSessionStore.getState().deleteSession('s1');

    const state = useSessionStore.getState();
    expect(state.sessions).toHaveLength(2);
    expect(state.sessions.map((s) => s.id)).toEqual(['s2', 's3']);
    // Should switch to the first remaining session
    expect(state.currentSessionId).toBe('s2');
  });

  test('deleteSession when deleting last session clears current and chatStore', async () => {
    useSessionStore.setState({
      sessions: [mockSession],
      currentSessionId: 's1',
    });
    useChatStore.setState({
      messages: mockMessages,
      currentSessionId: 's1',
    });

    vi.stubGlobal('fetch', mockFetchEmpty(204));

    await useSessionStore.getState().deleteSession('s1');

    const state = useSessionStore.getState();
    expect(state.sessions).toEqual([]);
    expect(state.currentSessionId).toBeNull();

    const chatState = useChatStore.getState();
    expect(chatState.messages).toEqual([]);
    expect(chatState.currentSessionId).toBeNull();
  });

  test('deleteSession calls correct URL', async () => {
    useSessionStore.setState({
      sessions: [mockSession, mockSession2],
      currentSessionId: null,
    });

    const fetchMock = mockFetchEmpty(204);
    vi.stubGlobal('fetch', fetchMock);

    await useSessionStore.getState().deleteSession('s2');

    expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s2', expect.objectContaining({
      method: 'DELETE',
    }));
  });

  // ---- fetchSessions ----

  test('fetchSessions populates sessions array', async () => {
    vi.stubGlobal('fetch', mockFetchJson([mockSession, mockSession2]));

    await useSessionStore.getState().fetchSessions();

    const state = useSessionStore.getState();
    expect(state.sessions).toHaveLength(2);
    expect(state.sessions[0]).toMatchObject({ id: 's1' });
    expect(state.sessions[1]).toMatchObject({ id: 's2' });
  });

  test('fetchSessions sets isLoading during fetch', async () => {
    // Use a deferred promise so we can check mid-flight state
    let resolvePromise: (value: any) => void;
    const deferred = new Promise<Response>((resolve) => {
      resolvePromise = resolve;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(deferred));

    const fetchPromise = useSessionStore.getState().fetchSessions();

    // Immediately after calling, isLoading should be true
    expect(useSessionStore.getState().isLoading).toBe(true);

    // Resolve with data
    resolvePromise!({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: [mockSession] }),
    });

    await fetchPromise;

    expect(useSessionStore.getState().isLoading).toBe(false);
    expect(useSessionStore.getState().sessions).toHaveLength(1);
  });

  test('fetchSessions handles empty response', async () => {
    vi.stubGlobal('fetch', mockFetchJson([]));

    await useSessionStore.getState().fetchSessions();

    expect(useSessionStore.getState().sessions).toEqual([]);
  });
});

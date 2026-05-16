import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { useProjectStore } from '../projectStore.js';
import { useSessionStore } from '../sessionStore.js';
import { useChatStore } from '../chatStore.js';
import type { Project, ProjectFile } from '@claude-web/shared';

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

const mockProject: Project = {
  id: 'proj-1',
  name: 'My Project',
  description: 'A test project',
  createdAt: '2025-06-01T00:00:00.000Z',
  updatedAt: '2025-06-01T00:00:00.000Z',
};

const mockProject2: Project = {
  id: 'proj-2',
  name: 'Other Project',
  description: 'Another test project',
  createdAt: '2025-06-02T00:00:00.000Z',
  updatedAt: '2025-06-02T00:00:00.000Z',
};

const mockFile: ProjectFile = {
  id: 'file-1',
  projectId: 'proj-1',
  filename: 'index.ts',
  mimeType: 'text/typescript',
  content: 'console.log("hello");',
  sizeBytes: 100,
  createdAt: '2025-06-01T00:00:00.000Z',
};

const mockFile2: ProjectFile = {
  id: 'file-2',
  projectId: 'proj-1',
  filename: 'README.md',
  mimeType: 'text/markdown',
  content: '# Hello',
  sizeBytes: 50,
  createdAt: '2025-06-01T01:00:00.000Z',
};

describe('projectStore', () => {
  beforeEach(() => {
    // Reset project store to initial state
    useProjectStore.setState({
      projects: [],
      currentProject: null,
      isLoading: false,
    });
    // Reset session and chat stores to initial state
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

  test('initial state: empty projects, no current project', () => {
    const state = useProjectStore.getState();
    expect(state.projects).toEqual([]);
    expect(state.currentProject).toBeNull();
    expect(state.isLoading).toBe(false);
  });

  // ---- fetchProjects ----

  test('fetchProjects populates projects array', async () => {
    vi.stubGlobal('fetch', mockFetchJson([mockProject, mockProject2]));

    await useProjectStore.getState().fetchProjects();

    const state = useProjectStore.getState();
    expect(state.projects).toHaveLength(2);
    expect(state.projects[0]).toMatchObject({ id: 'proj-1', name: 'My Project' });
    expect(state.projects[1]).toMatchObject({ id: 'proj-2', name: 'Other Project' });
  });

  test('fetchProjects handles empty response', async () => {
    vi.stubGlobal('fetch', mockFetchJson([]));

    await useProjectStore.getState().fetchProjects();

    expect(useProjectStore.getState().projects).toEqual([]);
  });

  test('fetchProjects sets isLoading during fetch', async () => {
    let resolvePromise: (value: any) => void;
    const deferred = new Promise<Response>((resolve) => {
      resolvePromise = resolve;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(deferred));

    const fetchPromise = useProjectStore.getState().fetchProjects();
    expect(useProjectStore.getState().isLoading).toBe(true);

    resolvePromise!({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: [mockProject] }),
    });

    await fetchPromise;
    expect(useProjectStore.getState().isLoading).toBe(false);
    expect(useProjectStore.getState().projects).toHaveLength(1);
  });

  // ---- createProject ----

  test('createProject adds to projects array and returns project', async () => {
    vi.stubGlobal('fetch', mockFetchJson(mockProject, 201));

    const created = await useProjectStore.getState().createProject('My Project', 'A test project');

    expect(created).toMatchObject({ id: 'proj-1', name: 'My Project' });
    const state = useProjectStore.getState();
    expect(state.projects).toHaveLength(1);
    expect(state.projects[0]).toMatchObject({ id: 'proj-1', name: 'My Project' });
  });

  test('createProject sends correct POST body', async () => {
    const fetchMock = mockFetchJson(mockProject, 201);
    vi.stubGlobal('fetch', fetchMock);

    await useProjectStore.getState().createProject('My Project', 'A test project');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/projects',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'My Project', description: 'A test project' }),
      }),
    );
  });

  test('createProject without description sends body without description field', async () => {
    const fetchMock = mockFetchJson({ ...mockProject, description: '' }, 201);
    vi.stubGlobal('fetch', fetchMock);

    await useProjectStore.getState().createProject('My Project');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/projects',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'My Project' }),
      }),
    );
  });

  // ---- openProject ----

  test('openProject sets currentProject and creates new session', async () => {
    const projectWithFiles = { ...mockProject, files: [mockFile, mockFile2] };
    const fetchMock = mockFetchJson(projectWithFiles);
    vi.stubGlobal('fetch', fetchMock);

    // Mock the session creation
    const createSessionMock = vi.fn().mockResolvedValue({
      id: 'new-session-1',
      title: 'My Project',
      projectId: 'proj-1',
      createdAt: '2025-06-03T00:00:00.000Z',
      updatedAt: '2025-06-03T00:00:00.000Z',
    });
    useSessionStore.setState({
      newSession: createSessionMock as any,
    });

    await useProjectStore.getState().openProject('proj-1');

    const state = useProjectStore.getState();
    expect(state.currentProject).not.toBeNull();
    expect(state.currentProject?.id).toBe('proj-1');
    expect(state.currentProject?.name).toBe('My Project');
    expect(state.currentProject?.files).toHaveLength(2);
    expect(state.currentProject?.files[0]).toMatchObject({ id: 'file-1', filename: 'index.ts' });
    expect(state.currentProject?.files[1]).toMatchObject({ id: 'file-2', filename: 'README.md' });
  });

  test('openProject creates a session linked to this project', async () => {
    const projectWithFiles = { ...mockProject, files: [] };
    vi.stubGlobal('fetch', mockFetchJson(projectWithFiles));

    const newSessionMock = vi.fn().mockResolvedValue(undefined);
    useSessionStore.setState({ newSession: newSessionMock } as any);

    await useProjectStore.getState().openProject('proj-1');

    expect(newSessionMock).toHaveBeenCalledWith('proj-1');
  });

  test('openProject fetches the correct URL', async () => {
    const projectWithFiles = { ...mockProject, files: [] };
    const fetchMock = mockFetchJson(projectWithFiles);
    vi.stubGlobal('fetch', fetchMock);

    // Mock newSession to avoid triggering session logic
    useSessionStore.setState({ newSession: vi.fn() } as any);

    await useProjectStore.getState().openProject('proj-1');

    expect(fetchMock).toHaveBeenCalledWith('/api/projects/proj-1');
  });

  // ---- uploadFile ----

  test('uploadFile adds file to currentProject.files', async () => {
    // Set current project first
    useProjectStore.setState({
      currentProject: { ...mockProject, files: [] },
    });

    vi.stubGlobal('fetch', mockFetchJson(mockFile, 201));

    await useProjectStore.getState().uploadFile({
      filename: 'index.ts',
      content: 'console.log("hello");',
      mimeType: 'text/typescript',
      sizeBytes: 100,
    });

    const state = useProjectStore.getState();
    expect(state.currentProject?.files).toHaveLength(1);
    expect(state.currentProject?.files[0]).toMatchObject({
      id: 'file-1',
      filename: 'index.ts',
      content: 'console.log("hello");',
      sizeBytes: 100,
    });
  });

  test('uploadFile sends correct POST body', async () => {
    useProjectStore.setState({
      currentProject: { ...mockProject, files: [] },
    });

    const fetchMock = mockFetchJson(mockFile, 201);
    vi.stubGlobal('fetch', fetchMock);

    const fileData = {
      filename: 'index.ts',
      content: 'console.log("hello");',
      mimeType: 'text/typescript',
      sizeBytes: 100,
    };
    await useProjectStore.getState().uploadFile(fileData);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/projects/proj-1/files',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fileData),
      }),
    );
  });

  test('uploadFile multiple files accumulates in currentProject.files', async () => {
    useProjectStore.setState({
      currentProject: { ...mockProject, files: [mockFile] },
    });

    vi.stubGlobal('fetch', mockFetchJson(mockFile2, 201));

    await useProjectStore.getState().uploadFile({
      filename: 'README.md',
      content: '# Hello',
      mimeType: 'text/markdown',
      sizeBytes: 50,
    });

    expect(useProjectStore.getState().currentProject?.files).toHaveLength(2);
  });

  // ---- deleteFile ----

  test('deleteFile removes file from currentProject.files', async () => {
    useProjectStore.setState({
      currentProject: { ...mockProject, files: [mockFile, mockFile2] },
    });

    vi.stubGlobal('fetch', mockFetchEmpty(204));

    await useProjectStore.getState().deleteFile('file-1');

    const state = useProjectStore.getState();
    expect(state.currentProject?.files).toHaveLength(1);
    expect(state.currentProject?.files[0]).toMatchObject({ id: 'file-2' });
  });

  test('deleteFile sends DELETE request to correct URL', async () => {
    useProjectStore.setState({
      currentProject: { ...mockProject, files: [mockFile] },
    });

    const fetchMock = mockFetchEmpty(204);
    vi.stubGlobal('fetch', fetchMock);

    await useProjectStore.getState().deleteFile('file-1');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/projects/proj-1/files/file-1',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});

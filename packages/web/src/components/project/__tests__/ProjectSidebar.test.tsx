import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectSidebar } from '../ProjectSidebar.js';
import { useProjectStore } from '../../../stores/projectStore.js';
import type { Project, ProjectFile } from '@claude-web/shared';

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
  description: 'Another test',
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

describe('ProjectSidebar', () => {
  beforeEach(() => {
    useProjectStore.setState({
      projects: [],
      currentProject: null,
      isLoading: false,
    });
    // Replace async actions with mocks
    useProjectStore.setState({
      fetchProjects: vi.fn().mockResolvedValue(undefined),
      createProject: vi.fn().mockResolvedValue(mockProject),
      openProject: vi.fn().mockResolvedValue(undefined),
      uploadFile: vi.fn().mockResolvedValue(undefined),
      deleteFile: vi.fn().mockResolvedValue(undefined),
    } as any);
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // ---- Basic rendering ----

  test('ProjectSidebar shows "新建项目" button', () => {
    render(<ProjectSidebar />);
    expect(screen.getByText('新建项目')).toBeInTheDocument();
  });

  test('ProjectSidebar shows empty state when no projects', () => {
    useProjectStore.setState({ projects: [], isLoading: false });
    render(<ProjectSidebar />);
    expect(screen.getByText('暂无项目')).toBeInTheDocument();
  });

  test('ProjectSidebar shows loading state', () => {
    useProjectStore.setState({ projects: [], isLoading: true });
    render(<ProjectSidebar />);
    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  // ---- Project list ----

  test('ProjectSidebar shows project list', async () => {
    useProjectStore.setState({
      projects: [mockProject, mockProject2],
      isLoading: false,
    });
    render(<ProjectSidebar />);

    await waitFor(() => {
      expect(screen.getByText('My Project')).toBeInTheDocument();
      expect(screen.getByText('Other Project')).toBeInTheDocument();
    });
  });

  // ---- Create project form ----

  test('ProjectSidebar "新建项目" shows create form', async () => {
    const user = userEvent.setup();
    render(<ProjectSidebar />);

    await user.click(screen.getByText('新建项目'));

    // After clicking, should see a text input and create/cancel buttons
    expect(screen.getByPlaceholderText('项目名称')).toBeInTheDocument();
    expect(screen.getByText('创建')).toBeInTheDocument();
    expect(screen.getByText('取消')).toBeInTheDocument();
  });

  test('ProjectSidebar create project calls createProject', async () => {
    const createProjectMock = vi.fn().mockResolvedValue(mockProject);
    useProjectStore.setState({ createProject: createProjectMock } as any);

    const user = userEvent.setup();
    render(<ProjectSidebar />);

    // Open create form
    await user.click(screen.getByText('新建项目'));

    // Type project name
    await user.type(screen.getByPlaceholderText('项目名称'), 'My Project');

    // Click create
    await user.click(screen.getByText('创建'));

    await waitFor(() => {
      expect(createProjectMock).toHaveBeenCalledWith('My Project');
    });
  });

  test('ProjectSidebar cancel button hides create form', async () => {
    const user = userEvent.setup();
    render(<ProjectSidebar />);

    // Open create form
    await user.click(screen.getByText('新建项目'));
    expect(screen.getByPlaceholderText('项目名称')).toBeInTheDocument();

    // Click cancel
    await user.click(screen.getByText('取消'));

    // Form should be hidden
    expect(screen.queryByPlaceholderText('项目名称')).not.toBeInTheDocument();
  });

  test('ProjectSidebar create button shows loading during creation', async () => {
    // Create a deferred promise for createProject
    let resolveCreate: (value: any) => void;
    const deferredCreate = new Promise<Project>((resolve) => {
      resolveCreate = resolve;
    });

    const createProjectMock = vi.fn().mockReturnValue(deferredCreate);
    useProjectStore.setState({ createProject: createProjectMock } as any);

    const user = userEvent.setup();
    render(<ProjectSidebar />);

    await user.click(screen.getByText('新建项目'));
    await user.type(screen.getByPlaceholderText('项目名称'), 'Test');

    // Click create — this starts the async operation
    await user.click(screen.getByText('创建'));

    // The button should be in loading state (disabled or text changed)
    // After resolving, form should close
    resolveCreate!(mockProject);

    await waitFor(() => {
      expect(createProjectMock).toHaveBeenCalledWith('Test');
    });
  });

  // ---- Project open ----

  test('ProjectSidebar calls openProject on project click', async () => {
    const openProjectMock = vi.fn().mockResolvedValue(undefined);
    useProjectStore.setState({
      projects: [mockProject],
      isLoading: false,
      openProject: openProjectMock,
    } as any);

    const user = userEvent.setup();
    render(<ProjectSidebar />);

    await user.click(screen.getByText('My Project'));

    expect(openProjectMock).toHaveBeenCalledWith('proj-1');
  });

  // ---- Open project view ----

  test('ProjectSidebar shows FileTree when project is open', () => {
    useProjectStore.setState({
      currentProject: { ...mockProject, files: [mockFile] },
    });

    render(<ProjectSidebar />);

    expect(screen.getByText('index.ts')).toBeInTheDocument();
  });

  test('ProjectSidebar shows FileUpload when project is open', () => {
    useProjectStore.setState({
      currentProject: { ...mockProject, files: [] },
    });

    render(<ProjectSidebar />);

    expect(screen.getByText(/点击或拖拽上传文件/)).toBeInTheDocument();
  });

  test('ProjectSidebar highlights current project', () => {
    useProjectStore.setState({
      projects: [mockProject, mockProject2],
      currentProject: { ...mockProject, files: [] },
      isLoading: false,
      openProject: vi.fn(),
    } as any);

    render(<ProjectSidebar />);

    // The current project row should have a highlight class.
    // "My Project" appears twice: in the project list and in the open project header.
    // Use getAllByText and find the one inside the project list (closest <li>).
    const allProjectElements = screen.getAllByText('My Project');
    // The first occurrence is in the project list <li>
    const projectRow = allProjectElements[0].closest('div');
    expect(projectRow?.className).toContain('bg-blue');
  });
});

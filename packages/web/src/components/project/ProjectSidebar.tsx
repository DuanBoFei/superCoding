import { useEffect, useState } from 'react';
import { useProjectStore } from '../../stores/projectStore.js';
import { FileTree } from './FileTree.js';
import { FileUpload } from './FileUpload.js';

export function ProjectSidebar() {
  const projects = useProjectStore((s) => s.projects);
  const currentProject = useProjectStore((s) => s.currentProject);
  const isLoading = useProjectStore((s) => s.isLoading);
  const fetchProjects = useProjectStore((s) => s.fetchProjects);
  const createProject = useProjectStore((s) => s.createProject);
  const openProject = useProjectStore((s) => s.openProject);
  const uploadFile = useProjectStore((s) => s.uploadFile);
  const deleteFile = useProjectStore((s) => s.deleteFile);

  const [isCreating, setIsCreating] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [isCreatingLoading, setIsCreatingLoading] = useState(false);

  // Fetch projects on mount
  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleCreateProject = async () => {
    const name = newProjectName.trim();
    if (!name) return;

    setIsCreatingLoading(true);
    try {
      await createProject(name);
      setNewProjectName('');
      setIsCreating(false);
    } catch {
      // Error handled by store / could add local error state
    } finally {
      setIsCreatingLoading(false);
    }
  };

  const handleCancelCreate = () => {
    setNewProjectName('');
    setIsCreating(false);
  };

  const handleUpload = (file: { filename: string; content: string; mimeType: string; sizeBytes: number }) => {
    uploadFile(file);
  };

  const handleDeleteFile = (fileId: string) => {
    deleteFile(fileId);
  };

  return (
    <div className="mt-2">
      {/* Projects list */}
      {isLoading ? (
        <div className="text-sm text-gray-400">加载中...</div>
      ) : projects.length === 0 && !currentProject ? (
        <div className="text-sm text-gray-400">暂无项目</div>
      ) : (
        <ul className="space-y-1" role="list">
          {projects.map((project) => {
            const isCurrent = currentProject?.id === project.id;
            return (
              <li key={project.id}>
                <div
                  onClick={() => openProject(project.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      openProject(project.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={`flex items-center px-2 py-1.5 rounded cursor-pointer text-sm ${
                    isCurrent
                      ? 'bg-blue-100 border-l-2 border-blue-500'
                      : 'hover:bg-gray-100 border-l-2 border-transparent'
                  }`}
                >
                  <span className="truncate text-gray-800">{project.name}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Create project button / form */}
      {!isCreating ? (
        <button
          type="button"
          onClick={() => setIsCreating(true)}
          className="mt-2 w-full text-left text-sm text-gray-500 hover:text-gray-700 px-2 py-1 rounded hover:bg-gray-100 transition-colors"
        >
          新建项目
        </button>
      ) : (
        <div className="mt-2 space-y-2">
          <input
            type="text"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleCreateProject();
              } else if (e.key === 'Escape') {
                handleCancelCreate();
              }
            }}
            placeholder="项目名称"
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:border-blue-400"
            disabled={isCreatingLoading}
            autoFocus
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCreateProject}
              disabled={isCreatingLoading || !newProjectName.trim()}
              className="px-3 py-1 text-xs rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCreatingLoading ? '创建中...' : '创建'}
            </button>
            <button
              type="button"
              onClick={handleCancelCreate}
              className="px-3 py-1 text-xs rounded border border-gray-300 text-gray-600 hover:bg-gray-100"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* Open project details: FileTree + FileUpload */}
      {currentProject && (
        <div className="mt-4 border-t border-gray-200 pt-3">
          <h3 className="text-xs font-semibold text-gray-500 mb-2">
            {currentProject.name}
          </h3>
          <FileTree files={currentProject.files} onDeleteFile={handleDeleteFile} />
          <div className="mt-3">
            <FileUpload onUpload={handleUpload} />
          </div>
        </div>
      )}
    </div>
  );
}

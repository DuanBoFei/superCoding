import { create } from 'zustand';
import type { Project, ProjectFile } from '@claude-web/shared';
import * as api from '../lib/api.js';
import { useSessionStore } from './sessionStore.js';

interface ProjectState {
  projects: Project[];
  currentProject: (Project & { files: ProjectFile[] }) | null;
  isLoading: boolean;

  fetchProjects: () => Promise<void>;
  createProject: (name: string, description?: string) => Promise<Project>;
  openProject: (projectId: string) => Promise<void>;
  uploadFile: (file: { filename: string; content: string; mimeType: string; sizeBytes: number }) => Promise<void>;
  deleteFile: (fileId: string) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  currentProject: null,
  isLoading: false,

  fetchProjects: async () => {
    set({ isLoading: true });
    try {
      const projects = await api.fetchProjects();
      set({ projects, isLoading: false });
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  createProject: async (name: string, description?: string) => {
    const project = await api.createProject(name, description);
    set((state) => ({
      projects: [...state.projects, project],
    }));
    return project;
  },

  openProject: async (projectId: string) => {
    const projectWithFiles = await api.fetchProject(projectId);
    set({ currentProject: projectWithFiles });

    // Create a new session linked to this project
    const sessionStore = useSessionStore.getState();
    await sessionStore.newSession(projectId);
  },

  uploadFile: async (file: { filename: string; content: string; mimeType: string; sizeBytes: number }) => {
    const { currentProject } = get();
    if (!currentProject) {
      throw new Error('No project is currently open');
    }

    const uploadedFile = await api.uploadFile(currentProject.id, file);

    set({
      currentProject: {
        ...currentProject,
        files: [...currentProject.files, uploadedFile],
      },
    });
  },

  deleteFile: async (fileId: string) => {
    const { currentProject } = get();
    if (!currentProject) {
      throw new Error('No project is currently open');
    }

    await api.deleteFile(currentProject.id, fileId);

    set({
      currentProject: {
        ...currentProject,
        files: currentProject.files.filter((f) => f.id !== fileId),
      },
    });
  },
}));

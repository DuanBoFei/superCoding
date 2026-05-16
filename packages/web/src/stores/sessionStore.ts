import { create } from 'zustand';
import type { Session } from '@claude-web/shared';
import * as api from '../lib/api.js';
import { useChatStore } from './chatStore.js';

interface SessionState {
  sessions: Session[];
  currentSessionId: string | null;
  currentProjectId: string | null;
  isLoading: boolean;

  fetchSessions: () => Promise<void>;
  newSession: (projectId?: string) => Promise<void>;
  switchSession: (sessionId: string) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  sessions: [],
  currentSessionId: null,
  currentProjectId: null,
  isLoading: false,

  fetchSessions: async () => {
    set({ isLoading: true });
    try {
      const sessions = await api.fetchSessions();
      const { currentSessionId } = get();
      // Auto-select the most recent session if none is active
      const newCurrentId = currentSessionId ?? (sessions.length > 0 ? sessions[0].id : null);
      set({ sessions, currentSessionId: newCurrentId, isLoading: false });
      if (newCurrentId && newCurrentId !== currentSessionId) {
        useChatStore.setState({ currentSessionId: newCurrentId });
      }
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  newSession: async (projectId?: string) => {
    const session = await api.createSession(projectId);
    set((state) => ({
      sessions: [...state.sessions, session],
      currentSessionId: session.id,
      currentProjectId: projectId ?? null,
    }));
    // Clear chat messages when starting a new session
    useChatStore.getState().clearMessages();
    // Update chatStore's currentSessionId as well
    useChatStore.setState({ currentSessionId: session.id });
  },

  switchSession: async (sessionId: string) => {
    const sessionWithMessages = await api.fetchSession(sessionId);
    const { messages, ...session } = sessionWithMessages;

    set({
      currentSessionId: sessionId,
      currentProjectId: null,
    });

    // Load session messages into chatStore
    useChatStore.setState({
      messages,
      currentSessionId: sessionId,
    });
  },

  deleteSession: async (sessionId: string) => {
    await api.deleteSession(sessionId);

    const { sessions, currentSessionId } = get();
    const newSessions = sessions.filter((s) => s.id !== sessionId);

    let newCurrentId = currentSessionId;
    if (currentSessionId === sessionId) {
      // Deleting the current session: switch to next available or null
      newCurrentId = newSessions.length > 0 ? newSessions[0].id : null;

      if (newCurrentId === null) {
        // No sessions left: clear chatStore
        useChatStore.getState().clearMessages();
        useChatStore.setState({ currentSessionId: null });
      } else {
        useChatStore.setState({ currentSessionId: newCurrentId });
      }
    }

    set({
      sessions: newSessions,
      currentSessionId: newCurrentId,
    });
  },
}));

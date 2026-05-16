// ============================================================
// Core entity types for AI Chat Web
// Shared between server and web packages
// ============================================================

/** Project entity */
export interface Project {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

/** File attached to a project */
export interface ProjectFile {
  id: string;
  projectId: string;
  filename: string;
  mimeType: string;
  content: string;
  sizeBytes: number;
  createdAt: string;
}

/** Chat session */
export interface Session {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Message role */
export type MessageRole = 'user' | 'assistant';

/** Single chat message */
export interface Message {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  artifacts: ArtifactData[];
  tokenUsage: TokenUsage | null;
  createdAt: string;
}

/** Parsed artifact data (code block extracted from assistant message) */
export interface ArtifactData {
  lang: string;
  content: string;
}

/** Token usage for assistant messages */
export interface TokenUsage {
  input: number;
  output: number;
}

/** Available model info */
export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
}

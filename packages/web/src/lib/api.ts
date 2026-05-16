import type { ModelInfo, Session, Message, Project, ProjectFile } from '@claude-web/shared';

const BASE_URL = '/api';

export async function fetchModels(): Promise<ModelInfo[]> {
  const response = await fetch(`${BASE_URL}/models`);
  if (!response.ok) {
    throw new Error(`Failed to fetch models: ${response.status} ${response.statusText}`);
  }
  const json = await response.json() as { data: ModelInfo[] };
  return json.data;
}

export async function createSession(projectId?: string): Promise<Session> {
  const response = await fetch(`${BASE_URL}/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(projectId ? { projectId } : {}),
  });
  if (!response.ok) {
    throw new Error(`Failed to create session: ${response.status} ${response.statusText}`);
  }
  const json = await response.json() as { data: Session };
  return json.data;
}

export async function fetchSessions(): Promise<Session[]> {
  const response = await fetch(`${BASE_URL}/sessions`);
  if (!response.ok) {
    throw new Error(`Failed to fetch sessions: ${response.status} ${response.statusText}`);
  }
  const json = await response.json() as { data: Session[] };
  return json.data;
}

export async function fetchSession(id: string): Promise<Session & { messages: Message[] }> {
  const response = await fetch(`${BASE_URL}/sessions/${encodeURIComponent(id)}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch session: ${response.status} ${response.statusText}`);
  }
  const json = await response.json() as { data: Session & { messages: Message[] } };
  return json.data;
}

export async function deleteSession(id: string): Promise<void> {
  const response = await fetch(`${BASE_URL}/sessions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Failed to delete session: ${response.status} ${response.statusText}`);
  }
}

export async function fetchProjects(): Promise<Project[]> {
  const response = await fetch(`${BASE_URL}/projects`);
  if (!response.ok) {
    throw new Error(`Failed to fetch projects: ${response.status} ${response.statusText}`);
  }
  const json = await response.json() as { data: Project[] };
  return json.data;
}

export async function createProject(name: string, description?: string): Promise<Project> {
  const body: Record<string, string> = { name };
  if (description) {
    body.description = description;
  }
  const response = await fetch(`${BASE_URL}/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Failed to create project: ${response.status} ${response.statusText}`);
  }
  const json = await response.json() as { data: Project };
  return json.data;
}

export async function fetchProject(id: string): Promise<Project & { files: ProjectFile[] }> {
  const response = await fetch(`${BASE_URL}/projects/${encodeURIComponent(id)}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch project: ${response.status} ${response.statusText}`);
  }
  const json = await response.json() as { data: Project & { files: ProjectFile[] } };
  return json.data;
}

export async function uploadFile(
  projectId: string,
  file: { filename: string; content: string; mimeType: string; sizeBytes: number },
): Promise<ProjectFile> {
  const response = await fetch(`${BASE_URL}/projects/${encodeURIComponent(projectId)}/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(file),
  });
  if (!response.ok) {
    throw new Error(`Failed to upload file: ${response.status} ${response.statusText}`);
  }
  const json = await response.json() as { data: ProjectFile };
  return json.data;
}

export async function deleteFile(projectId: string, fileId: string): Promise<void> {
  const response = await fetch(
    `${BASE_URL}/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}`,
    { method: 'DELETE' },
  );
  if (!response.ok) {
    throw new Error(`Failed to delete file: ${response.status} ${response.statusText}`);
  }
}

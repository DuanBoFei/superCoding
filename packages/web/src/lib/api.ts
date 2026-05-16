import type { ModelInfo, Session, Message } from '@claude-web/shared';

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

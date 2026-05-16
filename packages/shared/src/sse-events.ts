// ============================================================
// SSE (Server-Sent Events) stream event types
// Used for real-time chat streaming
// ============================================================

/** Union of all SSE event types emitted during chat streaming */
export type SSEEvent =
  | { type: 'text_delta'; content: string }
  | { type: 'artifact_start'; lang: string; position: number }
  | { type: 'artifact_end'; lang: string; position: number }
  | { type: 'done'; usage: { input: number; output: number } }
  | { type: 'error'; message: string };

import type { SSEEvent } from '@claude-web/shared';

export interface SSEConnection {
  stream: ReadableStream<SSEEvent>;
  abort: () => void;
}

/**
 * Create an SSE connection to the given URL.
 *
 * POSTs the body as JSON, expects a text/event-stream response.
 * Returns a ReadableStream of SSEEvent objects and an abort function.
 */
export function createSSEConnection(url: string, body: unknown): SSEConnection {
  const abortController = new AbortController();
  let bodyReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let buffer = '';

  const stream = new ReadableStream<SSEEvent>({
    async start(controller) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          body: JSON.stringify(body),
          signal: abortController.signal,
        });

        if (!response.ok) {
          controller.error(
            new Error(`SSE connection failed: ${response.status} ${response.statusText}`),
          );
          return;
        }

        if (!response.body) {
          controller.error(new Error('SSE response has no body'));
          return;
        }

        bodyReader = response.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
          const { done, value } = await bodyReader.read();

          if (done) {
            // Process any remaining buffered data
            if (buffer.trim()) {
              const parsed = parseSSELines(buffer);
              for (const event of parsed) {
                if (event.type === 'error') {
                  controller.error(new Error(event.message));
                  return;
                }
                controller.enqueue(event);
              }
            }
            controller.close();
            return;
          }

          buffer += decoder.decode(value, { stream: true });

          // Split by double newlines (SSE event delimiter)
          const parts = buffer.split('\n\n');
          // The last part may be incomplete — keep it in buffer
          buffer = parts.pop() || '';

          for (const part of parts) {
            if (!part.trim()) continue;
            const parsed = parseSSELines(part);
            for (const event of parsed) {
              if (event.type === 'error') {
                controller.error(new Error(event.message));
                return;
              }
              controller.enqueue(event);
            }
          }
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          controller.close();
          return;
        }
        controller.error(err instanceof Error ? err : new Error(String(err)));
      }
    },

    cancel() {
      bodyReader?.cancel().catch(() => {});
      abortController.abort();
    },
  });

  return {
    stream,
    abort: () => {
      bodyReader?.cancel().catch(() => {});
      abortController.abort();
    },
  };
}

/**
 * Parse SSE event lines from a complete event block.
 * Handles "data: <json>" lines. Each data line is parsed as JSON.
 */
function parseSSELines(text: string): SSEEvent[] {
  const events: SSEEvent[] = [];
  const lines = text.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('data: ')) {
      const jsonStr = trimmed.slice(6);
      try {
        const event = JSON.parse(jsonStr) as SSEEvent;
        events.push(event);
      } catch {
        // Skip unparseable JSON
      }
    }
  }

  return events;
}

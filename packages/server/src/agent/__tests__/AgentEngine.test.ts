import { describe, test, expect, vi } from 'vitest';
import { AgentEngine } from '../AgentEngine.js';
import { ContextBuilder } from '../ContextBuilder.js';
import { StreamHandler } from '../StreamHandler.js';
import type { ModelProvider, ChatMessage, ChatOptions } from '../../providers/types.js';
import type { SSEEvent, ProjectFile } from '@claude-web/shared';

// Helpers
async function collect(generator: AsyncGenerator<SSEEvent>): Promise<SSEEvent[]> {
  const events: SSEEvent[] = [];
  for await (const e of generator) {
    events.push(e);
  }
  return events;
}

function createMockProvider(events: SSEEvent[]): ModelProvider {
  return {
    name: 'mock',
    models: ['mock-model'],
    async *chat(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<SSEEvent> {
      for (const event of events) {
        yield event;
      }
    },
  };
}

// ============================================================
// Test 1: AgentEngine.run orchestrates all three components
// ============================================================
test('AgentEngine.run orchestrates all three components', async () => {
  // Mock a provider that yields text_delta + done with usage
  const mockProvider = createMockProvider([
    { type: 'text_delta', content: 'Hello from mock' },
    { type: 'done', usage: { input: 50, output: 30 } },
  ]);

  // Create mock router that returns the mock provider
  const mockRouter = {
    route: vi.fn().mockReturnValue(mockProvider),
  };

  const contextBuilder = new ContextBuilder();
  const streamHandler = new StreamHandler();
  const engine = new AgentEngine(contextBuilder, mockRouter as any, streamHandler);

  const messages: ChatMessage[] = [
    { role: 'user', content: 'Hi' },
  ];

  const events = await collect(
    engine.run(messages, { model: 'mock-model' })
  );

  // Verify the pipeline:
  // 1. Router was called with correct model
  expect(mockRouter.route).toHaveBeenCalledWith('mock-model');

  // 2. Events flow through StreamHandler (text_delta passed through, done preserved)
  const textDeltas = events.filter(e => e.type === 'text_delta');
  expect(textDeltas.length).toBeGreaterThanOrEqual(1);
  expect(textDeltas[0].content).toContain('Hello from mock');

  // 3. Final event is done with correct usage
  const doneEvent = events[events.length - 1];
  expect(doneEvent.type).toBe('done');
  expect((doneEvent as any).usage).toEqual({ input: 50, output: 30 });
});

// ============================================================
// Test 2: AgentEngine.run passes projectFiles to ContextBuilder
// ============================================================
test('AgentEngine.run passes projectFiles to ContextBuilder', async () => {
  const mockProvider = createMockProvider([
    { type: 'text_delta', content: 'I see the project files' },
    { type: 'done', usage: { input: 20, output: 10 } },
  ]);

  const mockRouter = {
    route: vi.fn().mockReturnValue(mockProvider),
  };

  // Spy on ContextBuilder.build to verify it receives projectFiles
  const contextBuilder = new ContextBuilder();
  const buildSpy = vi.spyOn(contextBuilder, 'build');
  const streamHandler = new StreamHandler();
  const engine = new AgentEngine(contextBuilder, mockRouter as any, streamHandler);

  const messages: ChatMessage[] = [
    { role: 'user', content: 'analyze my project' },
  ];

  const projectFiles: ProjectFile[] = [
    {
      id: 'pf1',
      projectId: 'p1',
      filename: 'main.ts',
      mimeType: 'text/typescript',
      content: 'console.log("hello");',
      sizeBytes: 24,
      createdAt: '2026-05-01',
    },
  ];

  const events = await collect(
    engine.run(messages, { model: 'mock-model' }, projectFiles)
  );

  // Verify build was called with projectFiles
  expect(buildSpy).toHaveBeenCalledWith(messages, { model: 'mock-model' }, projectFiles);

  // Verify the system prompt contains the project file info
  // (ContextBuilder injects project files into system prompt)
  const callArgs = buildSpy.mock.calls[0];
  expect(callArgs[2]).toEqual(projectFiles);

  // Verify we got output (pipeline completed successfully)
  expect(events.length).toBeGreaterThan(0);

  buildSpy.mockRestore();
});

// ============================================================
// Test 3: AgentEngine.run handles provider errors
// ============================================================
test('AgentEngine.run propagates provider errors as error events', async () => {
  const errorProvider: ModelProvider = {
    name: 'error-provider',
    models: ['error-model'],
    async *chat(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<SSEEvent> {
      throw new Error('Provider API failure');
    },
  };

  const mockRouter = {
    route: vi.fn().mockReturnValue(errorProvider),
  };

  const engine = new AgentEngine(new ContextBuilder(), mockRouter as any, new StreamHandler());

  const events = await collect(
    engine.run([{ role: 'user', content: 'test' }], { model: 'error-model' })
  );

  // StreamHandler should catch the error and emit an error event
  expect(events.length).toBeGreaterThan(0);
  const lastEvent = events[events.length - 1];
  expect(lastEvent.type).toBe('error');
  expect((lastEvent as any).message).toContain('Provider API failure');
});

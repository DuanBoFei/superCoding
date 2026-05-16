import type { SSEEvent, ProjectFile } from '@claude-web/shared';
import type { ChatMessage, ChatOptions } from '../providers/types.js';
import { ContextBuilder } from './ContextBuilder.js';
import { StreamHandler } from './StreamHandler.js';
import { ModelRouter } from '../providers/router.js';

/**
 * AgentEngine orchestrates the full LLM request pipeline:
 *   1. ContextBuilder.build()  — assemble messages with system prompt + project files
 *   2. ModelRouter.route()     — select the correct provider for the requested model
 *   3. provider.chat()         — stream raw SSE events from the LLM
 *   4. StreamHandler.process() — normalize output, parse artifact markers
 */
export class AgentEngine {
  constructor(
    private contextBuilder: ContextBuilder,
    private modelRouter: ModelRouter,
    private streamHandler: StreamHandler
  ) {}

  async *run(
    messages: ChatMessage[],
    options: ChatOptions,
    projectFiles?: ProjectFile[]
  ): AsyncGenerator<SSEEvent> {
    // 1. Build context — prepend system prompt with artifact instructions + project files
    const builtMessages = this.contextBuilder.build(messages, { model: options.model }, projectFiles);

    // 2. Route to the correct provider
    const provider = this.modelRouter.route(options.model);

    // 3. Get raw stream from the provider
    const rawStream = provider.chat(builtMessages, options);

    // 4. Process through stream handler (artifact parsing, error wrapping)
    for await (const event of this.streamHandler.process(rawStream)) {
      yield event;
    }
  }
}

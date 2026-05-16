import type { SSEEvent } from '@claude-web/shared';

export class StreamHandler {
  private artifactStack: Array<{ lang: string; position: number }> = [];
  private position = 0;
  private buffer = '';

  async *process(generator: AsyncGenerator<SSEEvent>): AsyncGenerator<SSEEvent> {
    try {
      for await (const event of generator) {
        if (event.type === 'text_delta') {
          yield* this.handleText(event.content);
        } else if (event.type === 'error') {
          yield event;
        } else if (event.type === 'done') {
          // Flush buffer before done
          if (this.buffer.trim()) {
            yield { type: 'text_delta', content: this.buffer };
            this.buffer = '';
          }
          yield event;
        }
      }
    } catch (err: any) {
      yield { type: 'error', message: err.message || 'Stream processing error' };
    }
  }

  private *handleText(content: string): Generator<SSEEvent> {
    this.buffer += content;

    while (true) {
      const startMatch = this.buffer.match(/<artifact\s+lang="([^"]+)">/);
      const endMatch = this.buffer.match(/<\/artifact>/);

      if (!startMatch && !endMatch) {
        // No artifact markers — yield safe prefix (keep some buffer for partial tags)
        if (this.buffer.length > 50) {
          const safeIndex = this.buffer.length - 50;
          yield { type: 'text_delta', content: this.buffer.slice(0, safeIndex) };
          this.buffer = this.buffer.slice(safeIndex);
        }
        break;
      }

      // Handle closing tag first if it comes before opening tag
      if (endMatch && (!startMatch || (endMatch.index! < startMatch.index!))) {
        // Yield text before </artifact>
        if (endMatch.index! > 0) {
          yield { type: 'text_delta', content: this.buffer.slice(0, endMatch.index) };
        }
        this.buffer = this.buffer.slice(endMatch.index! + '</artifact>'.length);

        if (this.artifactStack.length > 0) {
          const artifact = this.artifactStack.pop()!;
          yield { type: 'artifact_end', lang: artifact.lang, position: artifact.position };
        }
        continue;
      }

      // Handle opening tag
      if (startMatch) {
        // Yield text before <artifact>
        if (startMatch.index! > 0) {
          yield { type: 'text_delta', content: this.buffer.slice(0, startMatch.index) };
        }

        const lang = startMatch[1];
        this.buffer = this.buffer.slice(startMatch.index! + startMatch[0].length);

        yield { type: 'artifact_start', lang, position: this.position };
        this.artifactStack.push({ lang, position: this.position });
        this.position++;
        continue;
      }
    }
  }
}

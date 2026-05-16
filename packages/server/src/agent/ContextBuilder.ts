import type { ChatMessage } from '../providers/types.js';
import type { ProjectFile } from '@claude-web/shared';

export interface BuildOptions {
  model: string;
  contextWindowTokens?: number; // default 64000
}

export class ContextBuilder {
  build(
    messages: ChatMessage[],
    options: BuildOptions,
    projectFiles?: ProjectFile[]
  ): ChatMessage[] {
    const contextWindow = options.contextWindowTokens ?? 64000;
    const maxFileTokens = Math.floor(contextWindow * 0.4);
    const systemPrompt = this.buildSystemPrompt(projectFiles, maxFileTokens);

    const result: ChatMessage[] = [];
    if (systemPrompt) {
      result.push({ role: 'system', content: systemPrompt });
    }
    result.push(...messages);
    return result;
  }

  private buildSystemPrompt(files?: ProjectFile[], maxTokens?: number): string {
    let prompt = `You are an AI coding assistant. Respond in Markdown format.
For code blocks, wrap them with artifact tags to enable rich preview:
<artifact lang="typescript">
// code here
</artifact>
Supported languages: typescript, javascript, python, go, rust, json, markdown, css, html, sql, bash, yaml.`;

    if (files && files.length > 0 && maxTokens) {
      prompt += '\n\n## Project Files\n';
      let tokenBudget = maxTokens;
      for (const file of files) {
        const truncated = this.truncateContent(file.content, 4000);
        const entry = `\n### ${file.filename}\n\`\`\`\n${truncated}\n\`\`\`\n`;
        const estimatedTokens = Math.ceil(entry.length / 4); // rough estimate: 4 chars ≈ 1 token
        if (estimatedTokens <= tokenBudget) {
          prompt += entry;
          tokenBudget -= estimatedTokens;
        } else if (tokenBudget > 100) {
          prompt += `\n### ${file.filename}\n[内容已截断，文件过大]\n`;
          tokenBudget -= 50;
        }
      }
    }

    return prompt;
  }

  private truncateContent(content: string, maxChars: number): string {
    if (content.length <= maxChars) return content;
    return content.slice(0, maxChars) + '\n... [内容已截断]';
  }
}

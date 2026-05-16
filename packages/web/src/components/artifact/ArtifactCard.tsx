import { useState } from 'react';
import { CodePreview } from './CodePreview.js';

export interface ArtifactCardProps {
  lang: string;
  content: string;
  isStreaming?: boolean;
}

/** Map of language codes to human-readable names */
const LANG_NAMES: Record<string, string> = {
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  python: 'Python',
  go: 'Go',
  rust: 'Rust',
  json: 'JSON',
  css: 'CSS',
  html: 'HTML',
  sql: 'SQL',
  bash: 'Bash',
  yaml: 'YAML',
  markdown: 'Markdown',
};

/**
 * Collapsible card that wraps CodePreview.
 * - Expanded by default
 * - Collapses to a one-line summary (e.g. "TypeScript — 45 lines")
 * - Stays expanded while streaming
 */
export function ArtifactCard({ lang, content, isStreaming = false }: ArtifactCardProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  const langName = LANG_NAMES[lang] || lang;
  const lineCount = content ? content.split('\n').length : 0;

  const handleToggle = () => {
    // Don't allow collapsing while streaming
    if (!isStreaming) {
      setIsExpanded(!isExpanded);
    }
  };

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
      {/* Header bar */}
      <button
        type="button"
        onClick={handleToggle}
        className="w-full flex items-center justify-between px-4 py-2 bg-gray-100 hover:bg-gray-200 transition-colors text-left"
      >
        {isExpanded ? (
          <>
            <span className="text-sm font-medium text-gray-700">{langName}</span>
            <span className="text-xs text-gray-500">
              {isStreaming ? '' : '▼ collapse'}
            </span>
          </>
        ) : (
          <span className="text-sm text-gray-600">
            {langName} — {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>
        )}
      </button>

      {/* Content area */}
      {isExpanded && (
        <div className="p-3">
          <CodePreview code={content} lang={lang} isStreaming={isStreaming} />
        </div>
      )}
    </div>
  );
}

import hljs from 'highlight.js/lib/core';
import typescript from 'highlight.js/lib/languages/typescript';
import javascript from 'highlight.js/lib/languages/javascript';
import python from 'highlight.js/lib/languages/python';
import go from 'highlight.js/lib/languages/go';
import rust from 'highlight.js/lib/languages/rust';
import json from 'highlight.js/lib/languages/json';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import sql from 'highlight.js/lib/languages/sql';
import bash from 'highlight.js/lib/languages/bash';
import yaml from 'highlight.js/lib/languages/yaml';

// Register all supported languages
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('go', go);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('json', json);
hljs.registerLanguage('css', css);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('html', xml); // HTML uses xml highlighter
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('yaml', yaml);

export interface CodePreviewProps {
  code: string;
  lang: string;
  isStreaming?: boolean;
}

/**
 * Syntax-highlighted code block using highlight.js.
 * Shows code in a <pre><code> block with dark styling.
 * Handles unknown languages gracefully by falling back to plain text.
 */
export function CodePreview({ code, lang, isStreaming = false }: CodePreviewProps) {
  let highlightedHtml: string;

  try {
    const result = hljs.highlight(code, { language: lang });
    highlightedHtml = result.value;
  } catch {
    // If highlighting fails, fall back to plain escaped text
    highlightedHtml = escapeHtml(code);
  }

  return (
    <div className="relative">
      {/* Language badge */}
      <span className="absolute top-2 right-2 text-xs text-gray-400 bg-gray-800 px-2 py-0.5 rounded">
        {lang}
      </span>

      <pre className="bg-gray-900 text-gray-100 rounded-lg p-4 overflow-x-auto text-sm font-mono">
        <code
          className={`hljs language-${lang}`}
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
        {isStreaming && (
          <span
            data-testid="streaming-cursor"
            className="inline-block text-gray-100"
            style={{
              animation: 'blink 1s step-end infinite',
            }}
          >
            |
          </span>
        )}
      </pre>
    </div>
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CodePreview } from '../CodePreview.js';

describe('CodePreview', () => {
  test('highlights TypeScript code using highlight.js', () => {
    const { container } = render(
      <CodePreview code="const x: number = 1;" lang="typescript" />,
    );

    // The code element should contain the text
    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
    expect(codeElement!.textContent).toContain('const');
    expect(codeElement!.textContent).toContain('x');

    // highlight.js should add hljs classes
    expect(codeElement!.className).toContain('hljs');
  });

  test('highlights JavaScript code', () => {
    const { container } = render(
      <CodePreview code="const x = 1;" lang="javascript" />,
    );

    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
    expect(codeElement!.textContent).toContain('const');
    expect(codeElement!.className).toContain('hljs');
  });

  test('highlights Python code', () => {
    const { container } = render(
      <CodePreview code="def hello():\n    print('hi')" lang="python" />,
    );

    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
    expect(codeElement!.textContent).toContain('def');
    expect(codeElement!.textContent).toContain('print');
  });

  test('handles unknown language gracefully without crashing', () => {
    const { container } = render(
      <CodePreview code="some unknown code" lang="unknown-lang-xyz" />,
    );

    // Should still render a code block without throwing
    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
    expect(codeElement!.textContent).toContain('some unknown code');
  });

  test('shows language badge in top-right corner', () => {
    render(<CodePreview code="code" lang="typescript" />);

    const badge = screen.getByText('typescript');
    expect(badge).toBeInTheDocument();
  });

  test('shows blinking cursor when isStreaming is true', () => {
    render(
      <CodePreview code="partial code" lang="typescript" isStreaming={true} />,
    );

    const cursor = screen.getByTestId('streaming-cursor');
    expect(cursor).toBeInTheDocument();
  });

  test('does not show blinking cursor when isStreaming is false', () => {
    const { container } = render(
      <CodePreview code="complete code" lang="typescript" isStreaming={false} />,
    );

    const cursor = container.querySelector('[data-testid="streaming-cursor"]');
    expect(cursor).toBeNull();
  });

  test('escapes HTML in code to prevent XSS', () => {
    const { container } = render(
      <CodePreview code="<script>alert('xss')</script>" lang="html" />,
    );

    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
    // The script tag should be escaped, not executed
    expect(codeElement!.textContent).toContain('<script>');
    // It should NOT have an actual script element as a child
    expect(codeElement!.querySelector('script')).toBeNull();
  });

  test('renders with dark background styling', () => {
    const { container } = render(
      <CodePreview code="code" lang="typescript" />,
    );

    const preElement = container.querySelector('pre');
    expect(preElement).toBeInTheDocument();
    // Should have dark background classes
    expect(preElement!.className).toMatch(/bg-gray-9/);
  });

  test('renders with monospace font', () => {
    const { container } = render(
      <CodePreview code="code" lang="typescript" />,
    );

    const preElement = container.querySelector('pre');
    expect(preElement).toBeInTheDocument();
    expect(preElement!.className).toMatch(/font-mono/);
  });

  test('handles empty code string', () => {
    const { container } = render(<CodePreview code="" lang="typescript" />);

    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
  });

  test('handles multiline code', () => {
    const multilineCode = 'line1\nline2\nline3';
    const { container } = render(
      <CodePreview code={multilineCode} lang="typescript" />,
    );

    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
    expect(codeElement!.textContent).toContain('line1');
    expect(codeElement!.textContent).toContain('line2');
    expect(codeElement!.textContent).toContain('line3');
  });
});

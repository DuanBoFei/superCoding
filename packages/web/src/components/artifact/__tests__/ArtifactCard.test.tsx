import { describe, test, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ArtifactCard } from '../ArtifactCard.js';

describe('ArtifactCard', () => {
  test('renders code with syntax highlighting inside CodePreview', () => {
    const { container } = render(
      <ArtifactCard lang="typescript" content="const x = 1;" />,
    );

    // Should contain highlighted code
    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
    expect(codeElement!.textContent).toContain('const');
  });

  test('shows language label in the header', () => {
    render(<ArtifactCard lang="typescript" content="code" />);

    // Should show TypeScript label
    const label = screen.getByText('TypeScript');
    expect(label).toBeInTheDocument();
  });

  test('shows correct labels for all supported languages', () => {
    const langMap: Record<string, string> = {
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

    for (const [code, label] of Object.entries(langMap)) {
      const { container } = render(
        <ArtifactCard lang={code} content="test" />,
      );
      expect(screen.getByText(label)).toBeInTheDocument();
      // Clean up
      container.remove();
    }
  });

  test('defaults to expanded state', () => {
    const { container } = render(
      <ArtifactCard lang="typescript" content="const x = 1;" />,
    );

    // CodePreview should be visible
    const codeElement = container.querySelector('code');
    expect(codeElement).toBeInTheDocument();
  });

  test('toggles to collapsed state on header click', () => {
    const pythonCode = `def foo():\n  pass`;

    const { container } = render(
      <ArtifactCard lang="python" content={pythonCode} />,
    );

    // Initially expanded — code is visible (check code element exists)
    expect(container.querySelector('code')).toBeInTheDocument();

    // Click the header to collapse
    const header = screen.getByText('Python').closest('button')!;
    fireEvent.click(header);

    // Should show collapsed summary
    expect(screen.getByText(/Python — 2 lines/)).toBeInTheDocument();

    // Code should be hidden (no code element)
    expect(container.querySelector('code')).toBeNull();
  });

  test('toggles back to expanded on second click', () => {
    const rustCode = `fn main() {\n  println!("hi");\n}`;
    const { container } = render(
      <ArtifactCard lang="rust" content={rustCode} />,
    );

    // Click header to collapse
    const header = screen.getByText('Rust').closest('button')!;
    fireEvent.click(header);

    // Verify collapsed — code element should be gone
    expect(container.querySelector('code')).toBeNull();

    // Click again to expand
    const collapsedBtn = screen.getByText(/Rust — 3 lines/).closest('button')!;
    fireEvent.click(collapsedBtn);

    // Code should be visible again
    expect(container.querySelector('code')).toBeInTheDocument();
  });

  test('shows collapsed summary with line count', () => {
    const goCode = `package main\n\nfunc main() {\n\tfmt.Println("hello")\n}`;
    render(<ArtifactCard lang="go" content={goCode} />);

    // Click header to collapse
    const header = screen.getByText('Go').closest('button')!;
    fireEvent.click(header);

    // Should show "Go — 5 lines"
    expect(screen.getByText(/Go — 5 lines/)).toBeInTheDocument();
  });

  test('stays expanded when isStreaming is true', () => {
    render(
      <ArtifactCard lang="typescript" content="partial" isStreaming={true} />,
    );

    // Try to click the header
    const header = screen.getByText('TypeScript').closest('button')!;
    fireEvent.click(header);

    // Even after clicking, code should still be visible since isStreaming prevents collapse
    const codeElement = document.querySelector('code');
    expect(codeElement).toBeInTheDocument();
    // Streaming cursor should be shown
    expect(screen.getByTestId('streaming-cursor')).toBeInTheDocument();
  });

  test('handles single-line content in collapsed summary', () => {
    render(<ArtifactCard lang="json" content='{"key": "value"}' />);

    // Click header to collapse
    const header = screen.getByText('JSON').closest('button')!;
    fireEvent.click(header);

    // Should show "JSON — 1 line"
    expect(screen.getByText(/JSON — 1 line/)).toBeInTheDocument();
  });

  test('handles empty content', () => {
    render(<ArtifactCard lang="bash" content="" />);

    const label = screen.getByText('Bash');
    expect(label).toBeInTheDocument();
  });
});

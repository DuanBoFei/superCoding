import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileTree } from '../FileTree.js';
import type { ProjectFile } from '@claude-web/shared';

const mockFiles: ProjectFile[] = [
  {
    id: 'f1',
    projectId: 'p1',
    filename: 'index.ts',
    mimeType: 'text/typescript',
    content: 'console.log("hello");',
    sizeBytes: 1024,
    createdAt: '2025-06-01T00:00:00.000Z',
  },
  {
    id: 'f2',
    projectId: 'p1',
    filename: 'README.md',
    mimeType: 'text/markdown',
    content: '# Project',
    sizeBytes: 512,
    createdAt: '2025-06-01T01:00:00.000Z',
  },
  {
    id: 'f3',
    projectId: 'p1',
    filename: 'large-file.json',
    mimeType: 'application/json',
    content: '{}',
    sizeBytes: 2048000, // ~2MB
    createdAt: '2025-06-01T02:00:00.000Z',
  },
];

describe('FileTree', () => {
  test('FileTree shows file list', () => {
    render(<FileTree files={mockFiles} onDeleteFile={vi.fn()} />);
    expect(screen.getByText('index.ts')).toBeInTheDocument();
    expect(screen.getByText('README.md')).toBeInTheDocument();
    expect(screen.getByText('large-file.json')).toBeInTheDocument();
  });

  test('FileTree shows empty state when no files', () => {
    render(<FileTree files={[]} onDeleteFile={vi.fn()} />);
    expect(screen.getByText('暂无文件')).toBeInTheDocument();
  });

  test('FileTree delete button calls onDeleteFile', async () => {
    const onDeleteFile = vi.fn();
    const user = userEvent.setup();

    render(<FileTree files={mockFiles} onDeleteFile={onDeleteFile} />);

    // Find all delete buttons - there should be one per file
    const deleteButtons = screen.getAllByLabelText(/删除/);
    expect(deleteButtons).toHaveLength(3);

    // Click delete on the first file
    await user.click(deleteButtons[0]);

    expect(onDeleteFile).toHaveBeenCalledWith('f1');
    expect(onDeleteFile).toHaveBeenCalledTimes(1);
  });

  test('FileTree shows human-readable file sizes', () => {
    render(<FileTree files={mockFiles} onDeleteFile={vi.fn()} />);

    // 1024 bytes = 1.0KB
    expect(screen.getByText('1.0KB')).toBeInTheDocument();
    // 512 bytes = 512B
    expect(screen.getByText('512B')).toBeInTheDocument();
    // 2048000 bytes = ~2.0MB
    expect(screen.getByText('2.0MB')).toBeInTheDocument();
  });

  test('FileTree shows file icon', () => {
    render(<FileTree files={[mockFiles[0]]} onDeleteFile={vi.fn()} />);
    // Should show a file icon emoji
    expect(screen.getByText(/📄/)).toBeInTheDocument();
  });
});

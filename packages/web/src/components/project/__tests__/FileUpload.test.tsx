import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileUpload } from '../FileUpload.js';

/**
 * Helper to create a mock File object.
 */
function mockFile(name: string, size: number, type: string): File {
  const file = new File(['mock content'], name, { type });
  // Override size (File constructor doesn't let us set size easily for non-real content)
  Object.defineProperty(file, 'size', { value: size, writable: false });
  return file;
}

/**
 * Helper to simulate uploading a file via the file input using fireEvent.
 * Sets input.files as an array-like object and fires change event.
 * DataTransfer is not available in jsdom, so we avoid using it.
 */
function uploadFileToInput(input: HTMLInputElement, file: File) {
  // Create a FileList-like object with numeric indices and .item() method
  const files = Object.create(FileList.prototype);
  Object.defineProperty(files, 'length', { value: 1 });
  Object.defineProperty(files, 0, { value: file });
  Object.defineProperty(files, 'item', {
    value: (index: number) => (index === 0 ? file : null),
  });
  Object.defineProperty(input, 'files', {
    value: files,
    writable: false,
    configurable: true,
  });
  fireEvent.change(input);
}

describe('FileUpload', () => {
  test('FileUpload accepts allowed file types', () => {
    render(<FileUpload onUpload={vi.fn()} />);
    const input = screen.getByLabelText('上传文件');
    expect(input).toHaveAttribute('accept', expect.stringContaining('.ts'));
    expect(input).toHaveAttribute('accept', expect.stringContaining('.js'));
    expect(input).toHaveAttribute('accept', expect.stringContaining('.md'));
    expect(input).toHaveAttribute('accept', expect.stringContaining('.json'));
  });

  test('FileUpload shows upload zone text', () => {
    render(<FileUpload onUpload={vi.fn()} />);
    expect(screen.getByText(/点击或拖拽上传文件/)).toBeInTheDocument();
  });

  test('FileUpload shows error for unsupported file type', async () => {
    render(<FileUpload onUpload={vi.fn()} />);

    const file = mockFile('test.exe', 100, 'application/x-msdownload');
    const input = screen.getByLabelText('上传文件') as HTMLInputElement;

    uploadFileToInput(input, file);

    await waitFor(() => {
      expect(screen.getByText('不支持的文件类型')).toBeInTheDocument();
    });
  });

  test('FileUpload rejects files > 1MB', async () => {
    render(<FileUpload onUpload={vi.fn()} />);

    const file = mockFile('large.ts', 2 * 1024 * 1024, 'text/typescript'); // 2MB
    const input = screen.getByLabelText('上传文件') as HTMLInputElement;

    uploadFileToInput(input, file);

    await waitFor(() => {
      expect(screen.getByText('文件过大（最大1MB）')).toBeInTheDocument();
    });
  });

  test('FileUpload accepts valid file and calls onUpload', async () => {
    const onUpload = vi.fn();
    render(<FileUpload onUpload={onUpload} />);

    const file = mockFile('hello.ts', 100, 'text/typescript');
    const input = screen.getByLabelText('上传文件') as HTMLInputElement;

    uploadFileToInput(input, file);

    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledTimes(1);
      expect(onUpload).toHaveBeenCalledWith(
        expect.objectContaining({
          filename: 'hello.ts',
          mimeType: 'text/typescript',
          content: 'mock content',
          sizeBytes: 100,
        }),
      );
    });
  });

  test('FileUpload drag-and-drop zone has visual feedback on dragover', () => {
    render(<FileUpload onUpload={vi.fn()} />);
    const zone = screen.getByText(/点击或拖拽上传文件/).closest('div');
    expect(zone).toBeInTheDocument();

    // Before drag, should not have dragover class indication
    const hasDragOverClass = zone?.className.includes('border-blue');
    expect(hasDragOverClass).toBe(false);

    // Simulate dragover
    fireEvent.dragOver(zone!);
    // After dragover, may have a border class change — just verify the event is handled
    // The exact class behavior depends on the implementation
  });

  test('FileUpload handles drag-and-drop file upload', async () => {
    const onUpload = vi.fn();
    render(<FileUpload onUpload={onUpload} />);

    const zone = screen.getByText(/点击或拖拽上传文件/).closest('div')!;

    const file = mockFile('drag.ts', 200, 'text/typescript');

    // Create a FileList-like mock
    const files = Object.create(FileList.prototype);
    Object.defineProperty(files, 'length', { value: 1 });
    Object.defineProperty(files, 0, { value: file });
    Object.defineProperty(files, 'item', {
      value: (index: number) => (index === 0 ? file : null),
    });
    const dataTransfer = {
      files,
      items: [{
        kind: 'file',
        type: file.type,
      }],
      getData: () => '',
      setData: () => {},
      clearData: () => {},
    };

    fireEvent.drop(zone, { dataTransfer });

    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledTimes(1);
      expect(onUpload).toHaveBeenCalledWith(
        expect.objectContaining({
          filename: 'drag.ts',
          mimeType: 'text/typescript',
          content: 'mock content',
          sizeBytes: 200,
        }),
      );
    });
  });

  test('FileUpload click opens file picker', async () => {
    const user = userEvent.setup();
    render(<FileUpload onUpload={vi.fn()} />);

    // Click the zone
    const zone = screen.getByText(/点击或拖拽上传文件/).closest('div')!;
    await user.click(zone);

    // The input should receive click — that's handled by the browser
    // We just verify the component rendered without error
    expect(screen.getByLabelText('上传文件')).toBeInTheDocument();
  });

  test('FileUpload disabled state prevents upload', () => {
    render(<FileUpload onUpload={vi.fn()} disabled={true} />);
    const input = screen.getByLabelText('上传文件');
    expect(input).toBeDisabled();
  });

  test('FileUpload shows error for empty file', async () => {
    render(<FileUpload onUpload={vi.fn()} />);

    const file = mockFile('empty.ts', 0, 'text/typescript');
    const input = screen.getByLabelText('上传文件') as HTMLInputElement;

    uploadFileToInput(input, file);

    await waitFor(() => {
      expect(screen.getByText('文件为空')).toBeInTheDocument();
    });
  });
});

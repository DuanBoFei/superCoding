import { useState, useRef, useCallback } from 'react';

interface FileUploadProps {
  onUpload: (file: { filename: string; content: string; mimeType: string; sizeBytes: number }) => void;
  disabled?: boolean;
}

const ALLOWED_EXTENSIONS = [
  '.ts', '.tsx',
  '.js', '.jsx',
  '.json',
  '.md',
  '.txt',
  '.py',
  '.go',
  '.rs',
  '.css',
  '.html',
  '.yml', '.yaml',
  '.sh',
  '.sql',
];

const MAX_FILE_SIZE = 1 * 1024 * 1024; // 1MB

function getMimeType(filename: string, fileType: string): string {
  if (fileType && fileType !== '') {
    return fileType;
  }
  // Fallback mime types by extension
  const ext = filename.split('.').pop()?.toLowerCase();
  const mimeMap: Record<string, string> = {
    ts: 'text/typescript',
    tsx: 'text/typescript',
    js: 'text/javascript',
    jsx: 'text/javascript',
    json: 'application/json',
    md: 'text/markdown',
    txt: 'text/plain',
    py: 'text/x-python',
    go: 'text/x-go',
    rs: 'text/x-rust',
    css: 'text/css',
    html: 'text/html',
    yml: 'text/yaml',
    yaml: 'text/yaml',
    sh: 'text/x-shellscript',
    sql: 'text/x-sql',
  };
  return mimeMap[ext || ''] || 'text/plain';
}

function isAllowedFile(filename: string): boolean {
  const ext = '.' + filename.split('.').pop()?.toLowerCase();
  return ALLOWED_EXTENSIONS.includes(ext);
}

export function FileUpload({ onUpload, disabled = false }: FileUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    async (file: File) => {
      setError(null);

      if (!isAllowedFile(file.name)) {
        setError('不支持的文件类型');
        return;
      }

      if (file.size > MAX_FILE_SIZE) {
        setError('文件过大（最大1MB）');
        return;
      }

      if (file.size === 0) {
        setError('文件为空');
        return;
      }

      setIsUploading(true);
      try {
        const content = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsText(file);
        });

        onUpload({
          filename: file.name,
          content,
          mimeType: getMimeType(file.name, file.type),
          sizeBytes: file.size,
        });
      } catch {
        setError('读取文件失败');
      } finally {
        setIsUploading(false);
      }
    },
    [onUpload],
  );

  const handleInputChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        await handleFile(file);
      }
      // Reset input value so the same file can be re-uploaded
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    },
    [handleFile],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      const file = e.dataTransfer.files?.[0];
      if (file) {
        handleFile(file);
      }
    },
    [handleFile],
  );

  const handleClick = useCallback(() => {
    if (!disabled) {
      inputRef.current?.click();
    }
  }, [disabled]);

  const borderClass = isDragging
    ? 'border-blue-400 bg-blue-50'
    : 'border-gray-300 hover:border-gray-400';

  const cursorClass = disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer';

  return (
    <div className="w-full">
      <div
        onClick={handleClick}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-lg p-4 text-center text-sm text-gray-500 transition-colors ${borderClass} ${cursorClass}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            handleClick();
          }
        }}
        aria-label="上传文件区域"
      >
        {isUploading ? (
          <span>上传中...</span>
        ) : (
          <span>点击或拖拽上传文件</span>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_EXTENSIONS.join(',')}
        onChange={handleInputChange}
        disabled={disabled}
        className="sr-only"
        aria-label="上传文件"
        data-testid="file-upload-input"
      />
      {error && (
        <div className="mt-1 text-xs text-red-500" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

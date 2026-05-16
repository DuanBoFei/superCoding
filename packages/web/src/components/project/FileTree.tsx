import type { ProjectFile } from '@claude-web/shared';

interface FileTreeProps {
  files: ProjectFile[];
  onDeleteFile: (fileId: string) => void;
}

function formatFileSize(sizeBytes: number): string {
  if (sizeBytes < 1024) {
    return `${sizeBytes}B`;
  }
  if (sizeBytes < 1048576) {
    return `${(sizeBytes / 1024).toFixed(1)}KB`;
  }
  return `${(sizeBytes / 1048576).toFixed(1)}MB`;
}

export function FileTree({ files, onDeleteFile }: FileTreeProps) {
  if (files.length === 0) {
    return <div className="text-sm text-gray-400">暂无文件</div>;
  }

  return (
    <ul className="space-y-1" role="list">
      {files.map((file) => (
        <li key={file.id}>
          <div className="flex items-center justify-between px-2 py-1 rounded text-sm hover:bg-gray-100 group">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs" aria-hidden="true">📄</span>
              <span className="truncate text-gray-800" title={file.filename}>
                {file.filename}
              </span>
              <span className="text-xs text-gray-400 flex-shrink-0">
                {formatFileSize(file.sizeBytes)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onDeleteFile(file.id)}
              className="ml-2 text-gray-400 hover:text-red-500 flex-shrink-0 px-1 opacity-0 group-hover:opacity-100 transition-opacity"
              title={`删除 ${file.filename}`}
              aria-label={`删除 ${file.filename}`}
            >
              &times;
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

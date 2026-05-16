import type { Database } from 'sql.js';
import type { ProjectFile } from '@claude-web/shared';
import { v4 as uuidv4 } from 'uuid';
import { queryOne, runQuery } from '../db/connection.js';

const ALLOWED_MIME_TYPES = new Set([
  'text/typescript',
  'text/javascript',
  'application/json',
  'text/markdown',
  'text/plain',
  'text/x-python',
  'text/x-go',
  'text/x-rust',
  'text/css',
  'text/html',
  'application/x-yaml',
  'text/x-sh',
  'text/x-sql',
  'text/x-ms-python',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.txt',
  '.py', '.go', '.rs', '.css', '.html', '.yml', '.yaml',
  '.sh', '.sql',
]);

const MAX_FILE_SIZE = 1_048_576;

function getFileExtension(filename: string): string {
  const dotIndex = filename.lastIndexOf('.');
  if (dotIndex < 0) return '';
  return filename.slice(dotIndex).toLowerCase();
}

function isAllowedFileType(filename: string, mimeType: string): boolean {
  if (ALLOWED_MIME_TYPES.has(mimeType)) return true;
  const ext = getFileExtension(filename);
  if (ext && ALLOWED_EXTENSIONS.has(ext)) return true;
  return false;
}

export interface FileUploadData {
  filename: string;
  mimeType: string;
  content: string;
  sizeBytes: number;
}

export class FileService {
  constructor(private getDb: () => Database) {}

  upload(projectId: string, file: FileUploadData): ProjectFile {
    const db = this.getDb();

    if (!file.filename || !file.filename.trim()) {
      throw new Error('Filename is required');
    }

    const projectExists = queryOne(
      db,
      'SELECT id FROM projects WHERE id = ?',
      [projectId]
    );
    if (!projectExists) {
      throw new Error('Project not found');
    }

    if (!isAllowedFileType(file.filename, file.mimeType)) {
      throw new Error('File type not supported');
    }

    if (file.sizeBytes <= 0) {
      throw new Error('File is empty');
    }
    if (file.sizeBytes > MAX_FILE_SIZE) {
      throw new Error('File too large (max 1MB)');
    }

    const id = uuidv4();
    const now = new Date().toISOString();

    runQuery(
      db,
      'INSERT INTO project_files (id, project_id, filename, mime_type, content, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, projectId, file.filename, file.mimeType, file.content, file.sizeBytes, now]
    );

    return {
      id,
      projectId,
      filename: file.filename,
      mimeType: file.mimeType,
      content: file.content,
      sizeBytes: file.sizeBytes,
      createdAt: now,
    };
  }

  delete(fileId: string): void {
    const db = this.getDb();

    const exists = queryOne(db, 'SELECT id FROM project_files WHERE id = ?', [fileId]);
    if (!exists) {
      throw new Error(`File not found: ${fileId}`);
    }

    runQuery(db, 'DELETE FROM project_files WHERE id = ?', [fileId]);
  }
}

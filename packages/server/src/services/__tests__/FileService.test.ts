import { describe, test, expect, beforeAll, beforeEach } from 'vitest';
import initSqlJs, { Database } from 'sql.js';
import { runMigrations } from '../../db/schema.js';
import { FileService } from '../FileService.js';
import type { ProjectFile } from '@claude-web/shared';

let SQL: any;

describe('FileService', () => {
  let db: Database;
  let svc: FileService;
  let projectId: string;

  beforeAll(async () => {
    SQL = await initSqlJs();
  });

  beforeEach(() => {
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON');
    runMigrations(db);
    svc = new FileService(() => db);

    // Create a project to attach files to
    const now = new Date().toISOString();
    projectId = 'project-1';
    db.run(
      "INSERT INTO projects (id, name, description, created_at, updated_at) VALUES ('" +
        projectId + "', 'Test Project', '', '" + now + "', '" + now + "')"
    );
  });

  // ============================================================
  // upload
  // ============================================================
  test('upload saves file to project', () => {
    const file = svc.upload(projectId, {
      filename: 'app.ts',
      mimeType: 'text/typescript',
      content: 'const x: number = 1;',
      sizeBytes: 21,
    });

    expect(file.id).toBeTruthy();
    expect(file.projectId).toBe(projectId);
    expect(file.filename).toBe('app.ts');
    expect(file.mimeType).toBe('text/typescript');
    expect(file.content).toBe('const x: number = 1;');
    expect(file.sizeBytes).toBe(21);
    expect(file.createdAt).toBeTruthy();

    // Verify it's actually in the database
    const result = db.exec("SELECT id FROM project_files WHERE id = '" + file.id + "'");
    expect(result[0].values).toHaveLength(1);
  });

  test('upload throws for unsupported file type', () => {
    expect(() =>
      svc.upload(projectId, {
        filename: 'malware.exe',
        mimeType: 'application/x-msdownload',
        content: 'dangerous',
        sizeBytes: 9,
      })
    ).toThrow('File type not supported');
  });

  test('upload throws for empty file (0 bytes)', () => {
    expect(() =>
      svc.upload(projectId, {
        filename: 'empty.ts',
        mimeType: 'text/typescript',
        content: '',
        sizeBytes: 0,
      })
    ).toThrow('File is empty');
  });

  test('upload throws for file > 1MB', () => {
    const largeContent = 'x'.repeat(2000000);
    expect(() =>
      svc.upload(projectId, {
        filename: 'large.ts',
        mimeType: 'text/typescript',
        content: largeContent,
        sizeBytes: 2000000,
      })
    ).toThrow('File too large (max 1MB)');
  });

  test('upload handles Chinese filename', () => {
    const file = svc.upload(projectId, {
      filename: '中文文件名.ts',
      mimeType: 'text/typescript',
      content: '// Chinese filename test',
      sizeBytes: 23,
    });

    expect(file.id).toBeTruthy();
    expect(file.filename).toBe('中文文件名.ts');
    expect(file.projectId).toBe(projectId);
  });

  test('upload throws for unknown project', () => {
    expect(() =>
      svc.upload('nonexistent-project', {
        filename: 'app.ts',
        mimeType: 'text/typescript',
        content: 'code',
        sizeBytes: 4,
      })
    ).toThrow('Project not found');
  });

  test('upload throws for empty filename', () => {
    expect(() =>
      svc.upload(projectId, {
        filename: '',
        mimeType: 'text/typescript',
        content: 'code',
        sizeBytes: 4,
      })
    ).toThrow('Filename is required');
  });

  test('upload throws for whitespace-only filename', () => {
    expect(() =>
      svc.upload(projectId, {
        filename: '   ',
        mimeType: 'text/typescript',
        content: 'code',
        sizeBytes: 4,
      })
    ).toThrow('Filename is required');
  });

  test('upload accepts various allowed file types', () => {
    const allowedFiles = [
      { filename: 'test.js', mimeType: 'text/javascript', content: 'a', sizeBytes: 1 },
      { filename: 'test.json', mimeType: 'application/json', content: '{}', sizeBytes: 2 },
      { filename: 'test.md', mimeType: 'text/markdown', content: 'a', sizeBytes: 1 },
      { filename: 'test.txt', mimeType: 'text/plain', content: 'a', sizeBytes: 1 },
      { filename: 'test.py', mimeType: 'text/x-python', content: 'a', sizeBytes: 1 },
      { filename: 'test.go', mimeType: 'text/x-go', content: 'a', sizeBytes: 1 },
      { filename: 'test.rs', mimeType: 'text/x-rust', content: 'a', sizeBytes: 1 },
      { filename: 'test.css', mimeType: 'text/css', content: 'a', sizeBytes: 1 },
      { filename: 'test.html', mimeType: 'text/html', content: 'a', sizeBytes: 1 },
      { filename: 'test.yml', mimeType: 'application/x-yaml', content: 'a', sizeBytes: 1 },
      { filename: 'test.sh', mimeType: 'text/x-sh', content: 'a', sizeBytes: 1 },
      { filename: 'test.sql', mimeType: 'text/x-sql', content: 'a', sizeBytes: 1 },
    ];

    for (const f of allowedFiles) {
      const file = svc.upload(projectId, f);
      expect(file.id).toBeTruthy();
      expect(file.filename).toBe(f.filename);
    }
  });

  // ============================================================
  // delete
  // ============================================================
  test('delete removes file', () => {
    const file = svc.upload(projectId, {
      filename: 'to-delete.ts',
      mimeType: 'text/typescript',
      content: 'delete me',
      sizeBytes: 9,
    });

    svc.delete(file.id);

    // Verify it's gone from the database
    const result = db.exec("SELECT id FROM project_files WHERE id = '" + file.id + "'");
    expect(result.length).toBe(0);
  });

  test('delete throws for unknown fileId', () => {
    expect(() => svc.delete('nonexistent-file')).toThrow('File not found');
  });
});

import { describe, test, expect, beforeAll, beforeEach } from 'vitest';
import initSqlJs, { Database } from 'sql.js';
import { runMigrations } from '../../db/schema.js';
import { ProjectService } from '../ProjectService.js';
import type { Project, ProjectFile } from '@claude-web/shared';

let SQL: any;

describe('ProjectService', () => {
  let db: Database;
  let svc: ProjectService;

  beforeAll(async () => {
    SQL = await initSqlJs();
  });

  beforeEach(() => {
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON');
    runMigrations(db);
    svc = new ProjectService(() => db);
  });

  // ============================================================
  // create
  // ============================================================
  test('create returns project with given name', () => {
    const project = svc.create('my-test-project');

    expect(project.id).toBeTruthy();
    expect(project.name).toBe('my-test-project');
    expect(project.description).toBe('');
    expect(project.createdAt).toBeTruthy();
    expect(project.updatedAt).toBeTruthy();
  });

  test('create trims name and uses description', () => {
    const project = svc.create('  trimmed-name  ', 'A description');

    expect(project.name).toBe('trimmed-name');
    expect(project.description).toBe('A description');
  });

  test('create throws on empty name', () => {
    expect(() => svc.create('')).toThrow('Project name is required');
    expect(() => svc.create('   ')).toThrow('Project name is required');
  });

  // ============================================================
  // list
  // ============================================================
  test('list returns projects ordered by updatedAt DESC', () => {
    const p1 = svc.create('project-1');
    const p2 = svc.create('project-2');
    const p3 = svc.create('project-3');

    const list = svc.list();

    expect(list).toHaveLength(3);
    const ids = list.map((p: Project) => p.id);
    expect(ids).toContain(p1.id);
    expect(ids).toContain(p2.id);
    expect(ids).toContain(p3.id);
    // Verify DESC ordering: timestamps should be non-increasing
    for (let i = 0; i < list.length - 1; i++) {
      expect(list[i].updatedAt >= list[i + 1].updatedAt).toBe(true);
    }
  });

  test('list returns empty array when no projects exist', () => {
    const list = svc.list();
    expect(list).toEqual([]);
  });

  // ============================================================
  // getById
  // ============================================================
  test('getById returns project with files', () => {
    const project = svc.create('test-project', 'A test');

    // Insert files linked to this project
    db.run(
      "INSERT INTO project_files (id, project_id, filename, mime_type, content, size_bytes) VALUES " +
      "('f-1', '" + project.id + "', 'app.ts', 'text/typescript', 'const x = 1;', 13)"
    );
    db.run(
      "INSERT INTO project_files (id, project_id, filename, mime_type, content, size_bytes) VALUES " +
      "('f-2', '" + project.id + "', 'readme.md', 'text/markdown', '# Hello', 7)"
    );

    const result = svc.getById(project.id);

    expect(result.id).toBe(project.id);
    expect(result.name).toBe('test-project');
    expect(result.description).toBe('A test');
    expect(result.files).toHaveLength(2);

    expect(result.files[0].id).toBe('f-1');
    expect(result.files[0].filename).toBe('app.ts');
    expect(result.files[0].mimeType).toBe('text/typescript');
    expect(result.files[0].content).toBe('const x = 1;');
    expect(result.files[0].sizeBytes).toBe(13);
    expect(result.files[0].projectId).toBe(project.id);

    expect(result.files[1].id).toBe('f-2');
    expect(result.files[1].filename).toBe('readme.md');
  });

  test('getById returns project with empty files array when no files', () => {
    const project = svc.create('lonely-project');

    const result = svc.getById(project.id);

    expect(result.id).toBe(project.id);
    expect(result.files).toEqual([]);
  });

  test('getById throws for unknown id', () => {
    expect(() => svc.getById('nonexistent-id')).toThrow('Project not found');
  });
});

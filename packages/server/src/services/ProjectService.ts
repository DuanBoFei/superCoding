import type { Database } from 'sql.js';
import type { Project, ProjectFile } from '@claude-web/shared';
import { v4 as uuidv4 } from 'uuid';
import { queryAll, queryOne, runQuery } from '../db/connection.js';

export class ProjectService {
  constructor(private getDb: () => Database) {}

  create(name: string, description: string = ''): Project {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('Project name is required');
    }

    const db = this.getDb();
    const id = uuidv4();
    const now = new Date().toISOString();

    runQuery(
      db,
      'INSERT INTO projects (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [id, trimmed, description, now, now]
    );

    return {
      id,
      name: trimmed,
      description,
      createdAt: now,
      updatedAt: now,
    };
  }

  list(): Project[] {
    const db = this.getDb();
    const rows = queryAll(
      db,
      'SELECT id, name, description, created_at, updated_at FROM projects ORDER BY updated_at DESC'
    );

    return rows.map((row: any[]) => ({
      id: row[0] as string,
      name: row[1] as string,
      description: row[2] as string,
      createdAt: row[3] as string,
      updatedAt: row[4] as string,
    }));
  }

  getById(id: string): Project & { files: ProjectFile[] } {
    const db = this.getDb();

    const projectRow = queryOne(
      db,
      'SELECT id, name, description, created_at, updated_at FROM projects WHERE id = ?',
      [id]
    );

    if (!projectRow) {
      throw new Error(`Project not found: ${id}`);
    }

    const project: Project = {
      id: projectRow[0] as string,
      name: projectRow[1] as string,
      description: projectRow[2] as string,
      createdAt: projectRow[3] as string,
      updatedAt: projectRow[4] as string,
    };

    const fileRows = queryAll(
      db,
      'SELECT id, project_id, filename, mime_type, content, size_bytes, created_at FROM project_files WHERE project_id = ? ORDER BY created_at ASC',
      [id]
    );

    const files: ProjectFile[] = fileRows.map((fileRow: any[]) => ({
      id: fileRow[0] as string,
      projectId: fileRow[1] as string,
      filename: fileRow[2] as string,
      mimeType: fileRow[3] as string,
      content: fileRow[4] as string,
      sizeBytes: fileRow[5] as number,
      createdAt: fileRow[6] as string,
    }));

    return { ...project, files };
  }
}

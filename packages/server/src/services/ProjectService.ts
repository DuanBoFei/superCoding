import type { Database } from 'sql.js';
import type { Project, ProjectFile } from '@claude-web/shared';
import { v4 as uuidv4 } from 'uuid';

/**
 * ProjectService manages projects: create, list, getById.
 * getById includes a JOIN with project_files so callers get the full context.
 */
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
    const escapedDesc = description.replace(/'/g, "''");

    db.run(
      "INSERT INTO projects (id, name, description, created_at, updated_at) VALUES ('" +
        id + "', '" + trimmed.replace(/'/g, "''") + "', '" + escapedDesc + "', '" + now + "', '" + now + "')"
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
    const result = db.exec(
      'SELECT id, name, description, created_at, updated_at FROM projects ORDER BY updated_at DESC'
    );

    if (!result || result.length === 0) {
      return [];
    }

    return result[0].values.map((row: any[]) => ({
      id: row[0] as string,
      name: row[1] as string,
      description: row[2] as string,
      createdAt: row[3] as string,
      updatedAt: row[4] as string,
    }));
  }

  getById(id: string): Project & { files: ProjectFile[] } {
    const db = this.getDb();
    const escapedId = id.replace(/'/g, "''");

    // Fetch project
    const projectResult = db.exec(
      "SELECT id, name, description, created_at, updated_at FROM projects WHERE id = '" +
        escapedId + "'"
    );

    if (!projectResult || projectResult.length === 0 || projectResult[0].values.length === 0) {
      throw new Error(`Project not found: ${id}`);
    }

    const row = projectResult[0].values[0];
    const project: Project = {
      id: row[0] as string,
      name: row[1] as string,
      description: row[2] as string,
      createdAt: row[3] as string,
      updatedAt: row[4] as string,
    };

    // Fetch associated files
    const filesResult = db.exec(
      "SELECT id, project_id, filename, mime_type, content, size_bytes, created_at FROM project_files WHERE project_id = '" +
        escapedId + "' ORDER BY created_at ASC"
    );

    const files: ProjectFile[] = [];
    if (filesResult && filesResult.length > 0) {
      for (const fileRow of filesResult[0].values) {
        files.push({
          id: fileRow[0] as string,
          projectId: fileRow[1] as string,
          filename: fileRow[2] as string,
          mimeType: fileRow[3] as string,
          content: fileRow[4] as string,
          sizeBytes: fileRow[5] as number,
          createdAt: fileRow[6] as string,
        });
      }
    }

    return { ...project, files };
  }
}

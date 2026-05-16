import { describe, test, expect, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import initSqlJs, { Database } from 'sql.js';
import { createApp } from '../app.js';
import { runMigrations } from '../db/schema.js';

let SQL: any;

describe('File Routes', () => {
  let db: Database;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    SQL = await initSqlJs();
  });

  beforeEach(() => {
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON');
    runMigrations(db);
    app = createApp(() => db);
  });

  function createProject(name: string = 'test-project'): string {
    const now = new Date().toISOString();
    const id = 'p-' + Math.random().toString(36).slice(2, 10);
    db.run(
      "INSERT INTO projects (id, name, description, created_at, updated_at) VALUES ('" +
        id + "', '" + name + "', '', '" + now + "', '" + now + "')"
    );
    return id;
  }

  // ============================================================
  // POST /api/projects/:projectId/files
  // ============================================================
  test('POST /api/projects/:id/files creates file → 201', async () => {
    const projectId = createProject();

    const res = await request(app)
      .post('/api/projects/' + projectId + '/files')
      .send({
        filename: 'app.ts',
        content: Buffer.from('const x = 1;').toString('base64'),
        mimeType: 'text/typescript',
        sizeBytes: 13,
      })
      .expect('Content-Type', /json/)
      .expect(201);

    expect(res.body.data.filename).toBe('app.ts');
    expect(res.body.data.mimeType).toBe('text/typescript');
    expect(res.body.data.projectId).toBe(projectId);
    expect(res.body.data.id).toBeTruthy();
    expect(res.body.data.content).toBe('const x = 1;');
    expect(res.body.data.sizeBytes).toBe(13);
  });

  test('POST /api/projects/:id/files rejects with 422 for unsupported type', async () => {
    const projectId = createProject();

    const res = await request(app)
      .post('/api/projects/' + projectId + '/files')
      .send({
        filename: 'malware.exe',
        content: Buffer.from('bad').toString('base64'),
        mimeType: 'application/x-msdownload',
        sizeBytes: 3,
      })
      .expect('Content-Type', /json/)
      .expect(422);

    expect(res.body).toHaveProperty('error');
  });

  test('POST /api/projects/:id/files rejects with 400 for empty file', async () => {
    const projectId = createProject();

    const res = await request(app)
      .post('/api/projects/' + projectId + '/files')
      .send({
        filename: 'empty.ts',
        content: Buffer.from('').toString('base64'),
        mimeType: 'text/typescript',
        sizeBytes: 0,
      })
      .expect('Content-Type', /json/)
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  test('POST /api/projects/:id/files rejects with 413 for >1MB', async () => {
    const projectId = createProject();
    // Send a small body but with sizeBytes > 1MB to avoid Express body limit
    const res = await request(app)
      .post('/api/projects/' + projectId + '/files')
      .send({
        filename: 'large.ts',
        content: Buffer.from('small').toString('base64'),
        mimeType: 'text/typescript',
        sizeBytes: 2000000,
      })
      .expect('Content-Type', /json/)
      .expect(413);

    expect(res.body).toHaveProperty('error');
  });

  test('POST /api/projects/:id/files returns 404 for unknown project', async () => {
    const res = await request(app)
      .post('/api/projects/nonexistent-project/files')
      .send({
        filename: 'app.ts',
        content: Buffer.from('code').toString('base64'),
        mimeType: 'text/typescript',
        sizeBytes: 4,
      })
      .expect('Content-Type', /json/)
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });

  test('POST /api/projects/:id/files returns 400 for empty filename', async () => {
    const projectId = createProject();

    const res = await request(app)
      .post('/api/projects/' + projectId + '/files')
      .send({
        filename: '',
        content: Buffer.from('code').toString('base64'),
        mimeType: 'text/typescript',
        sizeBytes: 4,
      })
      .expect('Content-Type', /json/)
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  // ============================================================
  // DELETE /api/projects/:projectId/files/:fileId
  // ============================================================
  test('DELETE /api/projects/:id/files/:fid → 204', async () => {
    const projectId = createProject();

    // Create a file first via the API
    const createRes = await request(app)
      .post('/api/projects/' + projectId + '/files')
      .send({
        filename: 'to-delete.ts',
        content: Buffer.from('delete me').toString('base64'),
        mimeType: 'text/typescript',
        sizeBytes: 9,
      });
    const fileId = createRes.body.data.id;

    await request(app)
      .delete('/api/projects/' + projectId + '/files/' + fileId)
      .expect(204);

    // Verify it's actually deleted from DB
    const result = db.exec("SELECT id FROM project_files WHERE id = '" + fileId + "'");
    expect(result.length).toBe(0);
  });

  test('DELETE /api/projects/:id/files/:fid returns 404 for unknown', async () => {
    const projectId = createProject();

    const res = await request(app)
      .delete('/api/projects/' + projectId + '/files/nonexistent-file')
      .expect('Content-Type', /json/)
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });
});

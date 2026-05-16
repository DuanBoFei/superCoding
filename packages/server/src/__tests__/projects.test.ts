import { describe, test, expect, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import initSqlJs, { Database } from 'sql.js';
import { createApp } from '../app.js';
import { runMigrations } from '../db/schema.js';

let SQL: any;

describe('Project Routes', () => {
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

  // ============================================================
  // POST /api/projects
  // ============================================================
  test('POST /api/projects creates project → 201', async () => {
    const res = await request(app)
      .post('/api/projects')
      .send({ name: 'my-project' })
      .expect('Content-Type', /json/)
      .expect(201);

    expect(res.body.data.name).toBe('my-project');
    expect(res.body.data.id).toBeTruthy();
    expect(res.body.data.description).toBe('');
    expect(res.body.data.createdAt).toBeTruthy();
    expect(res.body.data.updatedAt).toBeTruthy();
  });

  test('POST /api/projects creates project with description', async () => {
    const res = await request(app)
      .post('/api/projects')
      .send({ name: 'with-desc', description: 'A description' })
      .expect(201);

    expect(res.body.data.name).toBe('with-desc');
    expect(res.body.data.description).toBe('A description');
  });

  test('POST /api/projects returns 400 for empty name', async () => {
    const res = await request(app)
      .post('/api/projects')
      .send({ name: '' })
      .expect('Content-Type', /json/)
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  test('POST /api/projects returns 400 when name field is missing', async () => {
    const res = await request(app)
      .post('/api/projects')
      .send({})
      .expect('Content-Type', /json/)
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  // ============================================================
  // GET /api/projects
  // ============================================================
  test('GET /api/projects returns list', async () => {
    // Create two projects first
    await request(app).post('/api/projects').send({ name: 'proj-1' });
    await request(app).post('/api/projects').send({ name: 'proj-2' });

    const res = await request(app)
      .get('/api/projects')
      .expect('Content-Type', /json/)
      .expect(200);

    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0]).toHaveProperty('id');
    expect(res.body.data[0]).toHaveProperty('name');
    expect(res.body.data[0]).toHaveProperty('description');
    expect(res.body.data[0]).toHaveProperty('createdAt');
    expect(res.body.data[0]).toHaveProperty('updatedAt');
  });

  test('GET /api/projects returns empty array when no projects', async () => {
    const res = await request(app)
      .get('/api/projects')
      .expect(200);

    expect(res.body.data).toEqual([]);
  });

  // ============================================================
  // GET /api/projects/:id
  // ============================================================
  test('GET /api/projects/:id returns project + files', async () => {
    // Create project
    const createRes = await request(app)
      .post('/api/projects')
      .send({ name: 'with-files' });
    const projectId = createRes.body.data.id;

    // Insert files via DB directly
    db.run(
      "INSERT INTO project_files (id, project_id, filename, mime_type, content, size_bytes) VALUES " +
      "('f-1', '" + projectId + "', 'app.ts', 'text/typescript', 'const x = 1;', 13)"
    );
    db.run(
      "INSERT INTO project_files (id, project_id, filename, mime_type, content, size_bytes) VALUES " +
      "('f-2', '" + projectId + "', 'readme.md', 'text/markdown', '# Hello', 7)"
    );

    const res = await request(app)
      .get('/api/projects/' + projectId)
      .expect('Content-Type', /json/)
      .expect(200);

    expect(res.body.data.id).toBe(projectId);
    expect(res.body.data.name).toBe('with-files');
    expect(res.body.data.files).toHaveLength(2);
    expect(res.body.data.files[0].id).toBe('f-1');
    expect(res.body.data.files[0].filename).toBe('app.ts');
    expect(res.body.data.files[1].id).toBe('f-2');
    expect(res.body.data.files[1].filename).toBe('readme.md');
  });

  test('GET /api/projects/:id returns 404 for unknown', async () => {
    const res = await request(app)
      .get('/api/projects/nonexistent-id')
      .expect('Content-Type', /json/)
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });
});

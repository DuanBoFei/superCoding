import initSqlJs, { Database, SqlJsStatic } from 'sql.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { dirname } from 'path';

let SQL: SqlJsStatic | null = null;
let dbInstance: Database | null = null;
let dbPath: string | undefined;

export async function initDb(path?: string): Promise<Database> {
  if (!SQL) {
    SQL = await initSqlJs();
  }

  if (path) {
    dbPath = path;
    const dir = dirname(path);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    if (existsSync(path)) {
      const buffer = readFileSync(path);
      dbInstance = new SQL.Database(buffer);
    } else {
      dbInstance = new SQL.Database();
    }
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run('PRAGMA foreign_keys = ON');
  return dbInstance;
}

export function getDb(): Database {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDb() first.');
  }
  return dbInstance;
}

export function saveDb(): void {
  if (dbInstance && dbPath) {
    const data = dbInstance.export();
    const buffer = Buffer.from(data);
    writeFileSync(dbPath, buffer);
  }
}

export function closeDb(): void {
  if (dbInstance) {
    saveDb();
    dbInstance.close();
    dbInstance = null;
  }
}

export function createTestDb(): Database {
  if (!SQL) {
    throw new Error('SQL.js not initialized. Call initSqlJs() first.');
  }
  const db = new SQL.Database();
  db.run('PRAGMA foreign_keys = ON');
  return db;
}

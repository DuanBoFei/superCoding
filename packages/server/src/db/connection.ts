import initSqlJs, { Database, SqlJsStatic, SqlValue, BindParams } from 'sql.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { dirname } from 'path';

export function queryAll(db: Database, sql: string, params: BindParams = []): SqlValue[][] {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: SqlValue[][] = [];
    while (stmt.step()) {
      rows.push(stmt.get());
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function queryOne(db: Database, sql: string, params: BindParams = []): SqlValue[] | null {
  const rows = queryAll(db, sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export function runQuery(db: Database, sql: string, params: BindParams = []): void {
  db.run(sql, params);
}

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

import { initDb, saveDb, closeDb } from './connection.js';
import { runMigrations } from './schema.js';

async function main() {
  const db = await initDb('data/chat.db');
  runMigrations(db);
  saveDb();
  closeDb();
  console.log('Migrations completed successfully.');
}

main().catch(console.error);

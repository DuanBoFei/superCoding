import 'dotenv/config';
import { createApp } from './app.js';
import { initDb, getDb, saveDb, closeDb } from './db/connection.js';
import { runMigrations } from './db/schema.js';

async function main() {
  await initDb('data/chat.db');
  runMigrations(getDb());
  saveDb();

  const app = createApp(() => getDb());
  const port = process.env.PORT || 3000;

  app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });

  process.on('SIGINT', () => { closeDb(); process.exit(0); });
  process.on('SIGTERM', () => { closeDb(); process.exit(0); });
}

main().catch((err) => { console.error(err); process.exit(1); });

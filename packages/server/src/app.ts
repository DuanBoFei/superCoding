import express from 'express';
import type { Database } from 'sql.js';
import modelsRouter from './routes/models.js';
import sessionsRouter from './routes/sessions.js';
import chatRouter from './routes/chat.js';

export function createApp(getDb?: () => Database) {
  const app = express();

  // JSON body parser
  app.use(express.json());

  // Store DB factory in app.locals for route access
  if (getDb) {
    app.locals.getDb = getDb;
  }

  // Routes
  app.use('/api/models', modelsRouter);
  app.use('/api/sessions', sessionsRouter);
  app.use('/api/chat', chatRouter);

  // 404 handler for unknown routes
  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Global error handler
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: err.message });
  });

  return app;
}

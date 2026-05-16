import express from 'express';
import modelsRouter from './routes/models.js';

export function createApp() {
  const app = express();

  // JSON body parser
  app.use(express.json());

  // Routes
  app.use('/api/models', modelsRouter);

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

import { Router, Request, Response } from 'express';
import { SessionService } from '../services/SessionService.js';

const router = Router();

/**
 * Get the SessionService instance from app.locals.
 * The DB factory is stored on the Express app when createApp(getDb) is called.
 */
function getService(req: Request): SessionService {
  const getDb = req.app.locals.getDb;
  if (!getDb) {
    throw new Error('Database not configured. Pass getDb to createApp().');
  }
  return new SessionService(getDb);
}

// POST /api/sessions — create a new session
router.post('/', (req: Request, res: Response) => {
  try {
    const svc = getService(req);
    const { projectId } = req.body as { projectId?: string };
    const session = svc.create(projectId);
    res.status(201).json({ data: session });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/sessions — list all sessions
router.get('/', (req: Request, res: Response) => {
  try {
    const svc = getService(req);
    const sessions = svc.list();
    res.json({ data: sessions });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/sessions/:id — get session by ID with messages
router.get('/:id', (req: Request, res: Response) => {
  try {
    const svc = getService(req);
    const session = svc.getById(req.params.id);
    res.json({ data: session });
  } catch (err: any) {
    if (err.message && err.message.startsWith('Session not found')) {
      res.status(404).json({ error: err.message });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

// DELETE /api/sessions/:id — delete a session
router.delete('/:id', (req: Request, res: Response) => {
  try {
    const svc = getService(req);
    svc.delete(req.params.id);
    res.status(204).send();
  } catch (err: any) {
    if (err.message && err.message.startsWith('Session not found')) {
      res.status(404).json({ error: err.message });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

export default router;

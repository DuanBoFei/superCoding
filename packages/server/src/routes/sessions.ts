import { Router, Request, Response } from 'express';
import { SessionService } from '../services/SessionService.js';
import { createSessionSchema } from '../lib/validation.js';

const router = Router();

function getService(req: Request): SessionService {
  const getDb = req.app.locals.getDb;
  if (!getDb) {
    throw new Error('Database not configured. Pass getDb to createApp().');
  }
  return new SessionService(getDb);
}

// POST /api/sessions — create a new session
router.post('/', (req: Request, res: Response) => {
  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }

  try {
    const svc = getService(req);
    const session = svc.create(parsed.data.projectId);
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

import { Router, Request, Response } from 'express';
import { ProjectService } from '../services/ProjectService.js';
import { createProjectSchema } from '../lib/validation.js';

const router = Router();

function getService(req: Request): ProjectService {
  const getDb = req.app.locals.getDb;
  if (!getDb) {
    throw new Error('Database not configured. Pass getDb to createApp().');
  }
  return new ProjectService(getDb);
}

// POST /api/projects — create a new project
router.post('/', (req: Request, res: Response) => {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }

  try {
    const svc = getService(req);
    const project = svc.create(parsed.data.name, parsed.data.description);
    res.status(201).json({ data: project });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/projects — list all projects
router.get('/', (req: Request, res: Response) => {
  try {
    const svc = getService(req);
    const projects = svc.list();
    res.json({ data: projects });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/projects/:id — get project by ID with files
router.get('/:id', (req: Request, res: Response) => {
  try {
    const svc = getService(req);
    const project = svc.getById(req.params.id);
    res.json({ data: project });
  } catch (err: any) {
    if (err.message && err.message.startsWith('Project not found')) {
      res.status(404).json({ error: err.message });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

export default router;

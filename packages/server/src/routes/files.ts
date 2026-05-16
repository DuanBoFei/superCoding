import { Router, Request, Response } from 'express';
import { FileService } from '../services/FileService.js';
import { uploadFileSchema } from '../lib/validation.js';

const router = Router();

function getService(req: Request): FileService {
  const getDb = req.app.locals.getDb;
  if (!getDb) {
    throw new Error('Database not configured. Pass getDb to createApp().');
  }
  return new FileService(getDb);
}

// POST /api/projects/:projectId/files — upload a file to a project
router.post('/:projectId/files', (req: Request, res: Response) => {
  const parsed = uploadFileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }

  try {
    const svc = getService(req);
    const { projectId } = req.params;
    const { filename, content, mimeType } = parsed.data;

    let decodedContent = '';
    let sizeBytes = parsed.data.sizeBytes ?? 0;
    if (content) {
      decodedContent = Buffer.from(content, 'base64').toString('utf-8');
      if (!sizeBytes) sizeBytes = decodedContent.length;
    }

    const file = svc.upload(projectId, {
      filename,
      mimeType,
      content: decodedContent,
      sizeBytes,
    });

    res.status(201).json({ data: file });
  } catch (err: any) {
    const msg: string = err.message || '';

    if (msg === 'Project not found') {
      res.status(404).json({ error: msg });
    } else if (msg === 'File type not supported') {
      res.status(422).json({ error: msg });
    } else if (msg === 'File too large (max 1MB)') {
      res.status(413).json({ error: msg });
    } else if (msg === 'File is empty' || msg === 'Filename is required') {
      res.status(400).json({ error: msg });
    } else {
      res.status(500).json({ error: msg });
    }
  }
});

// DELETE /api/projects/:projectId/files/:fileId — delete a file
router.delete('/:projectId/files/:fileId', (req: Request, res: Response) => {
  try {
    const svc = getService(req);
    svc.delete(req.params.fileId);
    res.status(204).send();
  } catch (err: any) {
    if (err.message && err.message.startsWith('File not found')) {
      res.status(404).json({ error: err.message });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

export default router;

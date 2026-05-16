import { Router, Request, Response } from 'express';
import { FileService } from '../services/FileService.js';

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
  try {
    const svc = getService(req);
    const { projectId } = req.params;
    const { filename, content, mimeType, sizeBytes } = req.body as {
      filename?: string;
      content?: string;
      mimeType?: string;
      sizeBytes?: number;
    };

    // Decode base64 content if provided
    let decodedContent = '';
    if (content) {
      decodedContent = Buffer.from(content, 'base64').toString('utf-8');
    }

    const file = svc.upload(projectId, {
      filename: filename || '',
      mimeType: mimeType || 'text/plain',
      content: decodedContent,
      sizeBytes: sizeBytes ?? decodedContent.length,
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

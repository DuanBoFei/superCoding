import { z } from 'zod';

export const sendMessageSchema = z.object({
  text: z.string().min(1, 'Text is required').refine(
    (v) => v.trim().length > 0,
    'Text cannot be only whitespace'
  ),
  model: z.string().min(1, 'Model is required'),
  projectId: z.string().optional(),
});

export const createSessionSchema = z.object({
  projectId: z.string().optional(),
});

export const createProjectSchema = z.object({
  name: z.string().min(1, 'Project name is required'),
  description: z.string().optional().default(''),
});

export const uploadFileSchema = z.object({
  filename: z.string().min(1, 'Filename is required'),
  content: z.string().optional(),
  mimeType: z.string().optional().default('text/plain'),
  sizeBytes: z.number().int().positive().optional(),
});

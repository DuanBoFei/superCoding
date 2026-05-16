import { Router, Request, Response } from 'express';
import type { Database } from 'sql.js';
import { ChatService } from '../services/ChatService.js';
import { AgentEngine } from '../agent/AgentEngine.js';
import { ContextBuilder } from '../agent/ContextBuilder.js';
import { StreamHandler } from '../agent/StreamHandler.js';
import { ModelRouter } from '../providers/router.js';

const router = Router();

/**
 * Build a ChatService instance from app.locals.
 *
 * Production path: wires up ContextBuilder → ModelRouter → StreamHandler → AgentEngine → ChatService.
 * Test path: uses app.locals.createChatService factory if provided.
 */
function getChatService(req: Request): ChatService {
  const getDb = req.app.locals.getDb;
  if (!getDb) {
    throw new Error('Database not configured. Pass getDb to createApp().');
  }

  // Test hook: allow injection of a custom ChatService factory
  if (req.app.locals.createChatService) {
    return (req.app.locals.createChatService as (getDb: () => Database) => ChatService)(getDb);
  }

  // Production: wire up the full dependency chain
  const contextBuilder = new ContextBuilder();
  const modelRouter = new ModelRouter();
  const streamHandler = new StreamHandler();
  const agentEngine = new AgentEngine(contextBuilder, modelRouter, streamHandler);
  return new ChatService(agentEngine, getDb);
}

// POST /api/chat/:sessionId
router.post('/:sessionId', async (req: Request, res: Response) => {
  const { text, model } = req.body as { text?: string; model?: string };
  const { sessionId } = req.params;

  // Validate: text is required and must be non-empty
  if (!text || text.trim().length === 0) {
    res.status(400).json({ error: 'Text is required' });
    return;
  }

  // Validate: model is required and must be non-empty
  if (!model || model.trim().length === 0) {
    res.status(400).json({ error: 'Model is required' });
    return;
  }

  try {
    const chatService = getChatService(req);
    const stream = chatService.send(sessionId, text, model);

    // Peek at the first event before committing to SSE.
    // If ChatService.send() throws during validation (e.g. session not found),
    // we can still return a proper JSON error because no SSE headers have been set yet.
    const first = await stream.next();

    if (first.done) {
      // Empty stream (no events) — end gracefully
      res.end();
      return;
    }

    // First event succeeded — set SSE headers and commit
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`data: ${JSON.stringify(first.value)}\n\n`);

    // Stream remaining events
    for await (const event of stream) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }

    res.end();
  } catch (err: any) {
    if (res.headersSent) {
      // Headers already flushed → write error as an inline SSE event
      res.write(`data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`);
      res.end();
    } else {
      // Before streaming started: return JSON error with proper status
      const status = err.message && err.message.startsWith('Session not found') ? 404 : 500;
      res.status(status).json({ error: err.message });
    }
  }
});

export default router;

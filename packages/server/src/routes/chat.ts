import { Router, Request, Response } from 'express';
import type { Database } from 'sql.js';
import { ChatService } from '../services/ChatService.js';
import { CompactionService } from '../services/CompactionService.js';
import { AgentEngine } from '../agent/AgentEngine.js';
import { ContextBuilder } from '../agent/ContextBuilder.js';
import { StreamHandler } from '../agent/StreamHandler.js';
import { ModelRouter } from '../providers/router.js';
import { sendMessageSchema } from '../lib/validation.js';

const router = Router();

function buildAgentEngine(): AgentEngine {
  const contextBuilder = new ContextBuilder();
  const modelRouter = new ModelRouter();
  const streamHandler = new StreamHandler();
  return new AgentEngine(contextBuilder, modelRouter, streamHandler);
}

function getChatService(req: Request): ChatService {
  const getDb = req.app.locals.getDb;
  if (!getDb) {
    throw new Error('Database not configured. Pass getDb to createApp().');
  }

  if (req.app.locals.createChatService) {
    return (req.app.locals.createChatService as (getDb: () => Database) => ChatService)(getDb);
  }

  const agentEngine = buildAgentEngine();
  const compactionService = new CompactionService(agentEngine, getDb);
  return new ChatService(agentEngine, getDb, compactionService);
}

// POST /api/chat/:sessionId
router.post('/:sessionId', async (req: Request, res: Response) => {
  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }

  const { text, model, projectId } = parsed.data;
  const { sessionId } = req.params;

  try {
    const chatService = getChatService(req);
    const stream = chatService.send(sessionId, text, model, projectId);

    const first = await stream.next();

    if (first.done) {
      res.end();
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`data: ${JSON.stringify(first.value)}\n\n`);

    for await (const event of stream) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }

    res.end();
  } catch (err: any) {
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`);
      res.end();
    } else {
      const status = err.message && err.message.startsWith('Session not found') ? 404 : 500;
      res.status(status).json({ error: err.message });
    }
  }
});

export default router;

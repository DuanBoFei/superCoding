import { Router } from 'express';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    data: [
      { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'anthropic' },
      { id: 'claude-opus-4-7', name: 'Claude Opus 4.7', provider: 'anthropic' },
      { id: 'gpt-4o', name: 'GPT-4o', provider: 'openai' },
      { id: 'deepseek-v3', name: 'DeepSeek V3', provider: 'deepseek' },
    ],
  });
});

export default router;

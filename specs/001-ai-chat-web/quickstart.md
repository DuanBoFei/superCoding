# Quickstart: AI Chat Web

**Feature**: 001-ai-chat-web
**Last Updated**: 2026-05-16

## Prerequisites

- Node.js 24+
- pnpm 9+
- Claude API Key (`CLAUDE_API_KEY`)
- OpenAI API Key (`OPENAI_API_KEY`)
- DeepSeek API Key (`DEEPSEEK_API_KEY`) — optional

## Setup

```bash
# 1. Clone and enter project
cd superCoding

# 2. Install dependencies
pnpm install

# 3. Set environment variables
cp .env.example .env
# Edit .env:
#   CLAUDE_API_KEY=sk-ant-...
#   OPENAI_API_KEY=sk-...
#   DEEPSEEK_API_KEY=sk-...

# 4. Initialize database
pnpm run db:migrate

# 5. Start dev servers
pnpm run dev
# → Backend: http://localhost:3000
# → Frontend: http://localhost:5173
```

## Available Scripts

```bash
# Monorepo root
pnpm install          # Install all dependencies
pnpm run dev          # Start both server + web in dev mode
pnpm run test         # Run all tests
pnpm run build        # Build both packages

# Server only
cd packages/server
pnpm run dev          # Start server on :3000
pnpm run test         # Run server tests (vitest)
pnpm run db:migrate   # Run database migrations

# Web only
cd packages/web
pnpm run dev          # Start Vite dev server on :5173
pnpm run test         # Run web tests (vitest + testing-library)
pnpm run build        # Production build
```

## Default Models

| Model ID | Provider | Required API Key |
|----------|----------|-----------------|
| `claude-sonnet-4-6` | Anthropic | `CLAUDE_API_KEY` |
| `claude-opus-4-7` | Anthropic | `CLAUDE_API_KEY` |
| `gpt-4o` | OpenAI | `OPENAI_API_KEY` |
| `deepseek-v3` | DeepSeek | `DEEPSEEK_API_KEY` |

## First Run

1. Open `http://localhost:5173`
2. A default session is auto-created
3. Select a model from the dropdown (default: Claude Sonnet 4.6)
4. Type a message and press Enter
5. Watch the AI response stream in real time

## TDD Workflow

```bash
# 1. Write a failing test
# 2. Run to confirm it fails (RED)
pnpm run test -- --run        # vitest run (not watch)

# 3. Implement the feature
# 4. Run test again (GREEN)
pnpm run test -- --run

# 5. Refactor
# 6. Run test again (confirm still GREEN)

# Watch mode for TDD loop:
pnpm run test                 # vitest watch mode
```

## Project Structure After Setup

```
superCoding/
├── node_modules/
├── packages/
│   ├── server/          # Express + better-sqlite3
│   │   └── src/
│   │       ├── routes/      # API routes
│   │       ├── services/    # Business logic
│   │       ├── providers/   # LLM adapters
│   │       ├── agent/       # Agent engine
│   │       └── db/          # SQLite + migrations
│   ├── web/             # React + Vite + Tailwind
│   │   └── src/
│   │       ├── components/  # React components
│   │       ├── stores/      # Zustand stores
│   │       └── lib/         # SSE client, API client
│   └── shared/          # TypeScript types
├── specs/
│   └── 001-ai-chat-web/
│       ├── spec.md          # Feature spec
│       ├── plan.md          # This plan
│       ├── research.md      # Research notes
│       ├── data-model.md    # Data model
│       ├── quickstart.md    # This file
│       └── contracts/
│           └── api.md       # API contract
├── .env.example
└── pnpm-workspace.yaml
```

## Common Issues

| Problem | Solution |
|---------|----------|
| `CLAUDE_API_KEY` not set | Copy `.env.example` to `.env` and fill in |
| Port 3000 in use | Set `PORT=3001` in `.env` |
| SQLite migration fails | Delete `data/` directory and re-run `pnpm run db:migrate` |
| Claude API 401 | Check API key prefix: must start with `sk-ant-` |
| DeepSeek 401 | Set `DEEPSEEK_API_KEY` in `.env` |

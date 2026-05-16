# Tasks: AI Chat Web

**Input**: Design documents from `/specs/001-ai-chat-web/`
**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/api.md ✅

**Tests**: TDD required per constitution — every implementation task below includes its corresponding test task as a single atomic unit. Write the test FIRST, verify it FAILS, then implement.

**Organization**: Tasks grouped by dependency layer. Each User Story (US) label links to spec acceptance scenarios.

## Format: `T{ID} [P?] [Story] Description`

- **[P]**: Can run in parallel with other [P] tasks in the same phase
- **[Story]**: US1=对话, US2=项目, US3=Artifact, US4=会话, US5=多模型, US6=压缩

---

## Phase 1: Setup（共享基础设施）

**Purpose**: 零依赖启动，所有后续任务的前置

### T01 [P] Monorepo 脚手架 + 共享类型

**职责**: 初始化 pnpm workspace、TypeScript 配置、shared 包的类型定义

**文件**:
- `package.json` — workspace root 含 `packages/server|web|shared`
- `pnpm-workspace.yaml`
- `tsconfig.base.json`
- `packages/shared/package.json`
- `packages/shared/src/types.ts` — Project, ProjectFile, Session, Message, ArtifactData, TokenUsage, ModelInfo
- `packages/shared/src/sse-events.ts` — SSEEvent 联合类型（text_delta | artifact_start | artifact_end | done | error）

**入参**: 无
**出参**: `pnpm install` 成功；`import { Message } from '@claude-web/shared'` 可在 server/web 中解析
**测试**: TypeScript 编译通过即验证

---

### T02 [P] 数据库 Schema + 连接管理

**职责**: SQLite 数据库初始化、4 张表 DDL、连接池单例

**文件**:
- `packages/server/package.json` — 含 `better-sqlite3` 依赖
- `packages/server/src/db/connection.ts` — 导出 `getDb(): Database` 单例
- `packages/server/src/db/schema.ts` — 导出 `runMigrations(db)` 执行 DDL（projects, project_files, sessions, messages + 索引）

**入参**: T01 shared types 可用
**出参**: 调用 `runMigrations()` 后 4 张表存在、索引存在、外键生效
**测试**:
```typescript
// 测试框架初始化
test('migrations create all tables', () => {
  const db = getDb(':memory:');
  runMigrations(db);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  expect(tables.map(t => t.name).sort()).toEqual(['messages','project_files','projects','sessions']);
});
test('foreign key cascade on session delete', () => { /* DELETE session → messages gone */ });
```

---

## Phase 2: Backend Foundation（后端基础）

**Purpose**: 后端骨架，阻塞所有 API 实现

### T03 Express 应用骨架 + 错误处理中间件

**职责**: Express 实例创建、JSON 解析、错误处理中间件、GET /api/models 端点

**文件**:
- `packages/server/src/index.ts` — 启动监听 `process.env.PORT || 3000`
- `packages/server/src/app.ts` — `createApp()` 装配中间件 + 挂载路由
- `packages/server/src/routes/models.ts` — `GET /api/models` 返回硬编码模型列表

**入参**: T02 DB 连接可用
**出参**: `GET /api/models` → `200 { data: ModelInfo[] }`
**测试**:
```typescript
test('GET /api/models returns model list', async () => {
  const app = createApp();
  const res = await request(app).get('/api/models');
  expect(res.status).toBe(200);
  expect(res.body.data).toBeInstanceOf(Array);
  expect(res.body.data[0]).toHaveProperty('id');
  expect(res.body.data[0]).toHaveProperty('provider');
});
test('unknown route returns 404', async () => { /* 404 JSON */ });
test('internal error returns 500 with error message', async () => { /* 500 JSON */ });
```

---

### T04 [P] 前端骨架 + Layout

**职责**: Vite + React + Tailwind 项目搭建，Layout 骨架组件

**文件**:
- `packages/web/package.json` — 含 react, react-dom, react-router-dom, zustand, tailwindcss 等
- `packages/web/vite.config.ts` — proxy `/api` → `localhost:3000`
- `packages/web/tailwind.config.ts`
- `packages/web/index.html`
- `packages/web/src/main.tsx`
- `packages/web/src/App.tsx` — BrowserRouter + 路由定义
- `packages/web/src/components/layout/Layout.tsx` — 桌面端两栏布局（Sidebar 280px + Main flex-1）
- `packages/web/src/components/layout/Sidebar.tsx` — 骨架占位（会话列表 + 项目列表区）

**入参**: T01 shared types 可用
**出参**: `pnpm run dev` → `localhost:5173` 显示 Layout 骨架
**测试**:
```typescript
test('Layout renders sidebar and main content area', () => {
  render(<Layout><div>content</div></Layout>);
  expect(screen.getByRole('complementary')).toBeInTheDocument(); // sidebar
  expect(screen.getByText('content')).toBeInTheDocument();
});
test('Layout sidebar has fixed width on desktop (>=1024px)', () => { /* 280px sidebar */ });
```

---

## Phase 3: Provider Layer（模型适配层）

**Purpose**: 多 LLM 统一抽象，每个 provider 独立可测

### T05 ModelProvider 接口 + ClaudeProvider

**职责**: 定义 `ModelProvider` 接口；实现 Claude API 流式调用，输出标准 SSEEvent AsyncGenerator

**文件**:
- `packages/server/src/providers/types.ts` — `ModelProvider` 接口 + `ChatOptions` 类型
- `packages/server/src/providers/claude.ts` — `ClaudeProvider`，使用 `@anthropic-ai/sdk` 的 `stream()` API

**入参**: shared types（Message, SSEEvent）
**出参**: `provider.chat(messages, options)` → `AsyncGenerator<SSEEvent>`
**设计复用**: 适配自 `claude-code-rev-main/src/services/api/claude.ts` 的 streaming 模式，去除 Bedrock/OAuth/GrowthBook 等 Anthropic 特有逻辑

**测试** (TDD):
```typescript
// Phase 1: RED — 以下测试在实现前运行，预期全部 FAIL

test('ClaudeProvider.chat yields text_delta events', async () => {
  // Mock Anthropic SDK stream
  const provider = new ClaudeProvider({ apiKey: 'test-key' });
  const events = [];
  for await (const e of provider.chat(
    [{ role: 'user', content: 'hi', ... }],
    { model: 'claude-sonnet-4-6' }
  )) { events.push(e); }
  
  expect(events.filter(e => e.type === 'text_delta').length).toBeGreaterThan(0);
  expect(events.at(-1)?.type).toBe('done');
});

test('ClaudeProvider throws on missing API key', () => { /* 构造时不传 key → 抛错 */ });
test('ClaudeProvider yields error event on API 429', () => { /* mock 429 → error event */ });
test('ClaudeProvider yields error event on API 401', () => { /* mock 401 → error event */ });
test('ClaudeProvider interrupt: breaking the async generator cleans up', () => { /* break 后无异常 */ });
```

---

### T06 [P] OpenAIProvider + DeepSeekProvider + ModelRouter

**职责**: OpenAI GPT-4o 和 DeepSeek V3（OpenAI 兼容）Provider；ModelRouter 根据模型 ID 分发

**文件**:
- `packages/server/src/providers/openai.ts` — `OpenAIProvider`，使用 `openai` SDK
- `packages/server/src/providers/deepseek.ts` — `DeepSeekProvider`，复用 `openai` SDK，baseURL → `api.deepseek.com`
- `packages/server/src/providers/router.ts` — `ModelRouter`，`route(modelId: string): ModelProvider`

**入参**: T05 的 `ModelProvider` 接口，`openai` SDK
**出参**: `router.route('gpt-4o')` → OpenAIProvider 实例；`router.route('deepseek-v3')` → DeepSeekProvider 实例
**设计复用**: Claude Code 的 provider 分发模式（`src/utils/model/model.ts`），但简化为 model-id → provider 的直接映射

**测试** (TDD):
```typescript
test('OpenAIProvider yields text_delta → done', () => { /* mock OpenAI stream */ });
test('DeepSeekProvider calls API with correct baseURL', () => { /* 验证 baseURL 指向 DeepSeek */ });
test('OpenAIProvider converts Message format to OpenAI ChatCompletionMessageParam', () => { /* 验证 role/content 映射 */ });
test('ModelRouter.route("gpt-4o") returns OpenAIProvider', () => { /* */ });
test('ModelRouter.route("deepseek-v3") returns DeepSeekProvider', () => { /* */ });
test('ModelRouter.route("unknown") throws', () => { /* */ });
```

---

## Phase 4: Agent Engine（核心编排层）

**Purpose**: LLM 调用的上下文组装、流处理、编排——整个系统的"大脑"

### T07 ContextBuilder + StreamHandler

**职责**: 
- ContextBuilder：组装 system prompt + 历史消息 + 项目文件（截断注入）+ artifact 标记指引
- StreamHandler：统一 provider 输出为 SSE 事件，解析 artifact 标记

**文件**:
- `packages/server/src/agent/ContextBuilder.ts` — `build(messages, options, projectFiles?) → Message[]`
- `packages/server/src/agent/StreamHandler.ts` — `process(generator: AsyncGenerator<SSEEvent>) → AsyncGenerator<SSEEvent>`

**入参**: T05 的 `ModelProvider` 接口，shared types
**出参**: 
- ContextBuilder: 完整的 `Message[]` 可直接传入 Provider
- StreamHandler: 标准化 SSE 事件流（artifact_start/end 包裹）

**设计复用**: 适配自 Claude Code 的 `src/utils/context.ts`（token 预算）和 `src/utils/messages.ts`（消息规范化），简化为单一职责模块

**测试** (TDD):
```typescript
// ContextBuilder
test('ContextBuilder includes system prompt with artifact marker instructions', () => {
  const result = builder.build([userMsg], { model: 'claude-sonnet-4-6' });
  expect(result[0].role).toBe('system');  // 或作为 system prompt 注入
  expect(result[0].content).toContain('<artifact'); // artifact 标记指引
});
test('ContextBuilder injects project files with truncation', () => {
  const files = [{ filename: 'a.ts', content: 'x'.repeat(8000), ... }];
  const result = builder.build([userMsg], { model: 'gpt-4o' }, files);
  const injected = result[0].content;
  expect(injected).toContain('a.ts');
  expect(injected).toContain('[内容已截断]');
});
test('ContextBuilder limits total file content to 40% of context window', () => { /* 大数据量场景 */ });
test('ContextBuilder keeps history messages intact', () => { /* 历史消息未修改 */ });
test('ContextBuilder returns only user message + system prompt when no files', () => { /* 无 projectFiles */ });

// StreamHandler
test('StreamHandler passes through text_delta events', () => { /* 透传 */ });
test('StreamHandler emits artifact_start when <artifact> tag opens', () => {
  // 输入 text_delta: '<artifact lang="ts">'
  // 输出 artifact_start + text_delta 去掉了标记
});
test('StreamHandler emits artifact_end when </artifact> tag closes', () => { /* */ });
test('StreamHandler emits done with usage when generator completes', () => { /* */ });
test('StreamHandler emits error event when generator throws', () => { /* */ });
test('StreamHandler handles multiple artifact blocks', () => { /* 多个 artifact */ });
```

---

### T08 AgentEngine + ChatService

**职责**: AgentEngine 编排三组件（ContextBuilder → ModelRouter → StreamHandler）；ChatService 保存消息、调用 AgentEngine、返回 SSE 流

**文件**:
- `packages/server/src/agent/AgentEngine.ts` — `run(messages, options, projectFiles?) → AsyncGenerator<SSEEvent>`
- `packages/server/src/services/ChatService.ts` — `send(sessionId, text, model, projectId?) → AsyncGenerator<SSEEvent>`

**入参**: T07 ContextBuilder + StreamHandler, T06 ModelRouter, T02 DB
**出参**: ChatService.send() 返回标准 SSE 流，消息已持久化

**测试** (TDD):
```typescript
// AgentEngine
test('AgentEngine.run orchestrates all three components', async () => {
  const engine = new AgentEngine(contextBuilder, modelRouter, streamHandler);
  const gen = await engine.run([userMsg], { model: 'gpt-4o' });
  // 验证 ContextBuilder 被调用
  // 验证 ModelRouter.route('gpt-4o') 被调用
  // 验证 StreamHandler.process 被调用
});

// ChatService
test('ChatService.send saves user message before streaming', async () => {
  const gen = await chatService.send('session-1', 'hello', 'claude-sonnet-4-6');
  // 验证 user message 已写入 DB
});
test('ChatService.send saves assistant message after done event', async () => {
  // 消费 generator → 验证 assistant message 已写入 DB
});
test('ChatService.send throws 404 for unknown session', async () => { /* 不存在的 sessionId */ });
test('ChatService.send throws 400 for empty text', async () => { /* text = '' */ });
```

---

## Phase 5: API + Frontend Core（核心链路）

**Purpose**: Session 管理 + 聊天 SSE 端点 + 前端聊天 UI——打通端到端

### T09 SessionService + Session REST Routes

**职责**: 会话 CRUD 的后端实现

**文件**:
- `packages/server/src/services/SessionService.ts` — `create(projectId?)`, `list()`, `getById(id)`, `delete(id)`
- `packages/server/src/routes/sessions.ts` — `GET/POST /api/sessions`, `GET/DELETE /api/sessions/:id`

**入参**: T02 DB
**出参**: REST API 符合 `contracts/api.md` 的 sessions 部分

**测试** (TDD):
```typescript
test('POST /api/sessions creates session with default title', async () => {
  const res = await request(app).post('/api/sessions').send({});
  expect(res.status).toBe(201);
  expect(res.body.data.title).toBe('New Chat');
  expect(res.body.data.id).toBeTruthy();
});
test('POST /api/sessions with projectId links session to project', async () => {
  // 先创建 project，再创建 session 关联它
  const res = await request(app).post('/api/sessions').send({ projectId: 'p-1' });
  expect(res.body.data.projectId).toBe('p-1');
});
test('GET /api/sessions returns list ordered by updatedAt DESC', async () => { /* */ });
test('GET /api/sessions/:id returns session + messages', async () => { /* */ });
test('GET /api/sessions/:id 404 for unknown', async () => { /* */ });
test('DELETE /api/sessions/:id cascades to messages', async () => { /* */ });
```

---

### T10 POST /api/chat SSE Route

**职责**: 聊天 SSE 端点，连接 HTTP 请求 → ChatService → SSE 响应

**文件**:
- `packages/server/src/routes/chat.ts` — `POST /api/chat/:sessionId`

**入参**: T08 ChatService, T09 sessions route（session 存在性校验）
**出参**: `text/event-stream` 响应，格式符合 `contracts/api.md` SSE 部分

**测试** (TDD):
```typescript
test('POST /api/chat returns 200 with text/event-stream content-type', async () => {
  // 先创建 session
  const res = await request(app)
    .post('/api/chat/session-1')
    .send({ text: 'hello', model: 'claude-sonnet-4-6' });
  expect(res.status).toBe(200);
  expect(res.headers['content-type']).toContain('text/event-stream');
});
test('POST /api/chat returns 400 when text is empty', async () => { /* */ });
test('POST /api/chat returns 400 when model is empty', async () => { /* */ });
test('POST /api/chat returns 404 when sessionId not found', async () => { /* */ });
test('POST /api/chat SSE event format: data: {...}\n\n per line', async () => {
  // 验证每行 SSE 事件格式正确
});
test('POST /api/chat stream includes artifact_start/artifact_end when code present', async () => { /* */ });
```

---

### T11 前端 SSE Client + chatStore

**职责**: SSE 连接管理库 + Zustand chatStore（流式消费核心）

**文件**:
- `packages/web/src/lib/sse.ts` — `createSSEConnection(url, body) → { stream, abort }`
- `packages/web/src/lib/api.ts` — REST API 客户端（sessions, projects, files, models）
- `packages/web/src/stores/chatStore.ts` — Zustand store：messages, isStreaming, sendMessage, abortStream, clearMessages

**入参**: T04 前端骨架, shared types
**出参**: `chatStore.sendMessage(text)` 触发完整 SSE 流消费，messages[] 实时更新

**测试** (TDD):
```typescript
// sse.ts
test('createSSEConnection parses text_delta events', async () => { /* mock ReadableStream */ });
test('createSSEConnection parses artifact_start/end events', async () => { /* */ });
test('createSSEConnection handles done event', async () => { /* */ });
test('createSSEConnection throws on error event', async () => { /* */ });
test('createSSEConnection abort cancels ReadableStream', async () => { /* */ });

// chatStore
test('chatStore initial state: empty messages, not streaming', () => {
  const { messages, isStreaming } = useChatStore.getState();
  expect(messages).toEqual([]);
  expect(isStreaming).toBe(false);
});
test('chatStore.sendMessage adds user message optimistically', async () => {
  // mock fetch
  await useChatStore.getState().sendMessage('hello');
  expect(useChatStore.getState().messages[0].role).toBe('user');
});
test('chatStore isStreaming=true during sendMessage', async () => { /* */ });
test('chatStore text_delta appends to assistant message content', async () => { /* */ });
test('chatStore abortStream stops streaming, keeps partial content', async () => { /* */ });
```

---

### T12 Chat UI Components

**职责**: 聊天界面组件——消息列表、消息气泡、输入框

**文件**:
- `packages/web/src/components/chat/ChatView.tsx` — 聊天主容器，组合 MessageList + ChatInput
- `packages/web/src/components/chat/MessageList.tsx` — 消息列表渲染，自动滚动到底部
- `packages/web/src/components/chat/MessageBubble.tsx` — 单条消息：role 区分、markdown 渲染、streaming 光标
- `packages/web/src/components/chat/ChatInput.tsx` — 输入框：提交/中断按钮、Enter/Shift+Enter、空消息校验

**入参**: T11 chatStore, shared types
**出参**: 完整聊天 UI，流式渲染，符合 spec Story 1 验收场景

**测试** (TDD):
```typescript
// ChatInput
test('ChatInput does not submit empty message', async () => { /* 空输入 + 点击 → sendMessage 未被调用 */ });
test('ChatInput submits on Enter, inserts newline on Shift+Enter', async () => { /* */ });
test('ChatInput shows "中断" button during streaming', async () => { /* isStreaming=true → button text */ });
test('ChatInput clears textarea after submit', async () => { /* */ });
test('ChatInput disables submit during streaming', async () => { /* button disabled */ });

// MessageBubble
test('MessageBubble renders user message right-aligned', async () => { /* user role → text-right */ });
test('MessageBubble renders assistant message left-aligned', async () => { /* assistant role → text-left */ });
test('MessageBubble renders markdown code blocks with syntax highlighting', async () => { /* ```ts → highlight.js */ });
test('MessageBubble shows blinking cursor when streaming', async () => { /* isStreaming + last msg → cursor */ });
test('MessageBubble renders artifact cards below message content', async () => { /* artifacts[] → ArtifactCard */ });

// MessageList
test('MessageList auto-scrolls to bottom on new message', async () => { /* scrollIntoView */ });
```

---

### T13 Session Frontend

**职责**: 会话管理 Zustand store + Sidebar 组件

**文件**:
- `packages/web/src/stores/sessionStore.ts` — Zustand：sessions, currentSessionId, currentProjectId, newSession, switchSession, deleteSession
- `packages/web/src/components/layout/Sidebar.tsx` — 完整实现：会话列表（切换/删除）+ 项目列表 + 新对话按钮

**入参**: T11 api client, T04 Layout 骨架
**出参**: 侧边栏可用，会话 CRUD 完整，符合 spec Story 4 验收场景

**测试** (TDD):
```typescript
// sessionStore
test('sessionStore.newSession creates + sets as current', async () => { /* */ });
test('sessionStore.newSession with projectId sets currentProjectId', async () => { /* */ });
test('sessionStore.switchSession loads messages into chatStore', async () => { /* */ });
test('sessionStore.deleteSession removes from list, resets current if needed', async () => { /* */ });

// Sidebar
test('Sidebar renders session list with current highlighted', async () => { /* */ });
test('Sidebar click session triggers switchSession', async () => { /* */ });
test('Sidebar "新对话" button triggers newSession', async () => { /* */ });
test('Sidebar delete removes session from list', async () => { /* */ });
test('Sidebar renders project list section', async () => { /* */ });
```

---

## Phase 6: Project System（项目系统）

**Purpose**: 项目管理 + 文件上传——区别于普通聊天的核心能力

### T14 Project Backend

**职责**: Project CRUD + File 上传/删除的服务和路由

**文件**:
- `packages/server/src/services/ProjectService.ts` — `create(name, desc?)`, `list()`, `getById(id)`
- `packages/server/src/services/FileService.ts` — `upload(projectId, file)`, `delete(fileId)`
- `packages/server/src/routes/projects.ts` — `GET/POST /api/projects`, `GET /api/projects/:id`
- `packages/server/src/routes/files.ts` — `POST/DELETE /api/projects/:id/files/:fid?`

**入参**: T02 DB, shared types
**出参**: REST API 符合 `contracts/api.md` 的 projects/files 部分

**测试** (TDD):
```typescript
// ProjectService
test('POST /api/projects creates project', async () => {
  const res = await request(app).post('/api/projects').send({ name: 'my-project' });
  expect(res.status).toBe(201);
  expect(res.body.data.name).toBe('my-project');
});
test('POST /api/projects returns 400 for empty name', async () => { /* */ });
test('GET /api/projects returns list', async () => { /* */ });
test('GET /api/projects/:id returns project + files', async () => { /* */ });

// FileService
test('POST /api/projects/:id/files uploads .ts file → 201', async () => { /* multipart upload */ });
test('POST /api/projects/:id/files rejects .exe → 422', async () => { /* unsupported type */ });
test('POST /api/projects/:id/files rejects empty file → 400', async () => { /* 0 byte */ });
test('POST /api/projects/:id/files rejects >1MB file → 413', async () => { /* too large */ });
test('POST /api/projects/:id/files handles Chinese filename', async () => { /* 中文文件名 */ });
test('DELETE /api/projects/:id/files/:fid → 204', async () => { /* */ });
```

---

### T15 Project Frontend

**职责**: 项目管理 Zustand store + 项目侧边栏 + 文件上传组件

**文件**:
- `packages/web/src/stores/projectStore.ts` — Zustand：projects, files, fetchProjects, openProject, uploadFile, deleteFile
- `packages/web/src/components/project/ProjectSidebar.tsx` — 项目列表
- `packages/web/src/components/project/FileTree.tsx` — 文件树展示
- `packages/web/src/components/project/FileUpload.tsx` — 拖拽/点击上传 + 文件类型校验反馈

**入参**: T11 api client, T14 project API
**出参**: 项目 UI 完整，符合 spec Story 2 验收场景

**测试** (TDD):
```typescript
// projectStore
test('projectStore.openProject creates session + fetches files', async () => { /* */ });
test('projectStore.uploadFile adds to files array', async () => { /* */ });
test('projectStore.deleteFile removes from files array', async () => { /* */ });

// FileUpload
test('FileUpload accepts .ts .tsx .js .jsx .json .md .txt .py .go .rs', async () => { /* accept attr */ });
test('FileUpload shows error for unsupported file type', async () => { /* .exe → error message */ });
test('FileUpload drag-and-drop triggers uploadFile', async () => { /* fireEvent.drop */ });
test('FileUpload click opens file picker', async () => { /* */ });
```

---

## Phase 7: Enhanced Features（增强功能）

**Purpose**: Markdown 兜底不可打断的 user story——Artifact 渲染 + 模型切换

### T16 Artifact 代码渲染

**职责**: ArtifactCard 组件（流式渲染 + 折叠）+ CodePreview（highlight.js）+ 集成到 MessageBubble

**文件**:
- `packages/web/src/components/artifact/ArtifactCard.tsx` — 流式接收代码、折叠/展开、语言标签
- `packages/web/src/components/artifact/CodePreview.tsx` — highlight.js 语法高亮
- 更新 `MessageBubble.tsx` — 集成 ArtifactCard 渲染
- 更新 `packages/server/src/agent/StreamHandler.ts` — 确保 artifact_start/end 事件正确输出

**入参**: T12 MessageBubble, T07 StreamHandler
**出参**: AI 回复中的代码块以高亮 Artifact 卡片展示，符合 spec Story 3 验收场景

**测试** (TDD):
```typescript
// ArtifactCard
test('ArtifactCard renders code with syntax highlighting', async () => { /* highlight.js */ });
test('ArtifactCard shows language label', async () => { /* "TypeScript" badge */ });
test('ArtifactCard toggles expand/collapse', async () => { /* click → collapse; re-click → expand */ });
test('ArtifactCard defaults to expanded', async () => { /* initial state */ });
test('ArtifactCard streams tokens during generation', async () => { /* content updates while streaming */ });

// CodePreview
test('CodePreview highlights TypeScript code correctly', async () => { /* token spans have hljs classes */ });
test('CodePreview handles unknown language gracefully', async () => { /* no lang → no highlight, no error */ });
```

---

### T17 [P] 模型选择器 + modelStore

**职责**: 模型切换 Zustand store + ModelSelector 组件

**文件**:
- `packages/web/src/stores/modelStore.ts` — Zustand：selectedModel, setModel
- `packages/web/src/components/chat/ModelSelector.tsx` — 下拉选择器，按 provider 分组

**入参**: T12 ChatInput（嵌入 ModelSelector）
**出参**: 用户可切换模型，符合 spec Story 5 验收场景

**测试** (TDD):
```typescript
// modelStore
test('modelStore initializes with default model', () => { /* selectedModel 非空 */ });
test('modelStore.setModel updates selectedModel', () => { /* */ });

// ModelSelector
test('ModelSelector shows current model name', async () => { /* */ });
test('ModelSelector dropdown shows models grouped by provider', async () => { /* */ });
test('ModelSelector selecting a model updates modelStore and closes dropdown', async () => { /* */ });
```

---

## Phase 8: Compaction + Polish（压缩 + 收尾）

**Purpose**: 最后一个 MVP 功能 + 端到端验证

### T18 CompactionService

**职责**: 异步压缩——消息计数检查、LLM 摘要生成、DB 替换

**文件**:
- `packages/server/src/services/CompactionService.ts` — `shouldCompact(sessionId)`, `compact(sessionId)`
- `packages/server/src/services/CompactionService.ts` — 内含 `CompactionStrategy` 接口 + `FixedCountCompaction` 实现

**入参**: T02 DB, T08 ChatService（复用 LLM 调用能力）
**出参**: 超过 50 条消息的会话在后台异步压缩，符合 spec Story 6 验收场景
**设计复用**: 适配自 `claude-code-rev-main/src/services/compact/compact.ts` 的压缩编排逻辑，去除 hook/transcript/agent-fork

**测试** (TDD):
```typescript
test('shouldCompact returns false for 30 messages', async () => {
  // 创建 session + 30 条消息
  expect(await compactionService.shouldCompact('session-1')).toBe(false);
});
test('shouldCompact returns true for 51 messages', async () => { /* */ });
test('compact replaces oldest 30 messages with 1 summary, keeps latest 20', async () => {
  // 创建 session + 51 条消息
  await compactionService.compact('session-1');
  // 验证：messages 表只剩 1(user#51) + 1(summary) + 20(recent) = 22 条
});
test('compact summary contains topic of removed messages', async () => { /* 内容验证 */ });
test('compact does not block — executed asynchronously', async () => { /* */ });
test('CompactionStrategy can be swapped', async () => { /* 注入自定义策略 → 生效 */ });
```

---

## Dependencies & Execution Order

```
Phase 1: Setup
    T01 ─┬─→ T03 → T05 → T06
         │              ↘
         └─→ T04         T07 → T08 → T10
                                     ↘
Phase 2: Backend Foundation          T09
    T03  ← blocks all API
    T04  ← parallel with T03

Phase 3-4: Provider + Agent
    T05 → T06 → T07 → T08

Phase 5: API + Frontend Core
    T08 → T10 (chat SSE)
    T09 (sessions, depends on T02)
    T11 → T12 → T13 (frontend, depends on T04 + T10)
    
Phase 6: Project
    T14 (depends on T02)
    T15 (depends on T14 + T11)

Phase 7: Enhanced
    T16 (depends on T12 + T07)
    T17 (depends on T12)

Phase 8: Polish
    T18 (depends on T08)
```

### 并行机会

| Phase | 可并行任务 |
|-------|-----------|
| Setup | T01, T02 |
| Foundation | T03, T04 |
| Provider | T05, T06（T06 实现不依赖 T05 测试通过，但依赖 T05 接口定义） |
| Enhanced | T16, T17 |

### 每个 Phase 的 Checkpoint

- **Phase 1 完成**: `pnpm install` + TypeScript 编译通过
- **Phase 2 完成**: `GET /api/models` 返回 200 + 前端 Layout 可见
- **Phase 3 完成**: 三个 Provider 各自独立通过测试
- **Phase 4 完成**: AgentEngine 编排测试通过；ChatService 保存消息到 DB
- **Phase 5 完成**: 🎯 **MVP 核心可用** — 可以对话、管理会话
- **Phase 6 完成**: 项目 + 文件上下文可用
- **Phase 7 完成**: Artifact 高亮 + 模型切换可用
- **Phase 8 完成**: 🎯 **完整 MVP** — 所有 6 个 User Story 可独立验证

# Claude Web — 设计规格说明书

> 版本: v1.0-MVP  
> 日期: 2026-05-16  
> 状态: 已确认

---

## 1. 项目概述

构建一个 web 端 AI 编程助手应用（类 claude.ai），支持多模型对话、项目文件上下文注入、Artifact 代码渲染。

### MVP 范围

- 多模型对话（Claude / OpenAI / DeepSeek）
- 项目管理 + 文件上传
- Artifact 代码高亮预览
- 会话管理 + 流式 SSE 响应
- 自动上下文压缩（固定条数策略）
- 单用户，无登录

### 非 MVP（预留扩展点）

- 用户认证 / 多租户
- 跨会话记忆系统
- 工具执行（shell、文件编辑等）
- 插件 / MCP 集成
- 团队协作

---

## 2. 技术栈

| 层 | 选型 |
|---|------|
| 语言 | TypeScript (strict) |
| 运行时 | Node.js 24+ |
| 包管理 | pnpm workspace (monorepo) |
| 后端 | Express.js |
| 数据库 | SQLite (better-sqlite3) |
| 前端 | React 18 + Vite + Tailwind CSS |
| 状态管理 | Zustand |
| 代码高亮 | highlight.js |
| Markdown | marked |
| 测试(后端) | vitest |
| 测试(前端) | vitest + @testing-library/react |

---

## 3. 项目结构

```
claude-web/
├── package.json                # workspace root
├── tsconfig.base.json
├── packages/
│   ├── server/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── app.ts
│   │       ├── routes/
│   │       │   ├── chat.ts
│   │       │   ├── sessions.ts
│   │       │   ├── projects.ts
│   │       │   └── files.ts
│   │       ├── services/
│   │       │   ├── ChatService.ts
│   │       │   ├── AgentEngine.ts
│   │       │   ├── ProjectService.ts
│   │       │   ├── FileService.ts
│   │       │   └── CompactionService.ts
│   │       ├── providers/
│   │       │   ├── types.ts
│   │       │   ├── claude.ts
│   │       │   ├── openai.ts
│   │       │   └── deepseek.ts
│   │       ├── agent/
│   │       │   ├── ContextBuilder.ts
│   │       │   └── StreamHandler.ts
│   │       └── db/
│   │           ├── connection.ts
│   │           ├── schema.ts
│   │           └── migrations/
│   │
│   ├── web/
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   ├── tailwind.config.ts
│   │   └── src/
│   │       ├── main.tsx
│   │       ├── App.tsx
│   │       ├── pages/
│   │       │   ├── ChatPage.tsx
│   │       │   └── ProjectPage.tsx
│   │       ├── components/
│   │       │   ├── chat/
│   │       │   │   ├── ChatView.tsx
│   │       │   │   ├── MessageList.tsx
│   │       │   │   ├── MessageBubble.tsx
│   │       │   │   ├── ChatInput.tsx
│   │       │   │   └── ModelSelector.tsx
│   │       │   ├── artifact/
│   │       │   │   ├── ArtifactCard.tsx
│   │       │   │   └── CodePreview.tsx
│   │       │   ├── project/
│   │       │   │   ├── ProjectSidebar.tsx
│   │       │   │   ├── FileTree.tsx
│   │       │   │   └── FileUpload.tsx
│   │       │   └── layout/
│   │       │       ├── Sidebar.tsx
│   │       │       └── Layout.tsx
│   │       ├── stores/
│   │       │   ├── chatStore.ts
│   │       │   ├── sessionStore.ts
│   │       │   ├── projectStore.ts
│   │       │   └── modelStore.ts
│   │       └── lib/
│   │           ├── api.ts
│   │           └── sse.ts
│   │
│   └── shared/
│       ├── package.json
│       └── src/
│           ├── types.ts
│           └── sse-events.ts
```

---

## 4. 数据模型

### 4.1 SQLite Schema

```sql
CREATE TABLE projects (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT DEFAULT '',
  created_at  TEXT DEFAULT (datetime('now')),
  updated_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE project_files (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  filename    TEXT NOT NULL,
  mime_type   TEXT NOT NULL,
  content     TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL,
  created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,
  title       TEXT DEFAULT 'New Chat',
  project_id  TEXT REFERENCES projects(id) ON DELETE SET NULL,
  created_at  TEXT DEFAULT (datetime('now')),
  updated_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE messages (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content     TEXT NOT NULL,
  artifacts   TEXT DEFAULT '[]',
  token_usage TEXT,
  created_at  TEXT DEFAULT (datetime('now'))
);

CREATE INDEX idx_messages_session ON messages(session_id, created_at);
CREATE INDEX idx_sessions_updated ON sessions(updated_at DESC);
CREATE INDEX idx_project_files_project ON project_files(project_id);
```

### 4.2 类型定义 (`packages/shared/src/types.ts`)

```typescript
type Project = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
};

type ProjectFile = {
  id: string;
  projectId: string;
  filename: string;
  mimeType: string;
  content: string;
  sizeBytes: number;
  createdAt: string;
};

type Session = {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
};

type Message = {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;           // markdown
  artifacts: ArtifactData[]; // 结构化 artifact
  tokenUsage: TokenUsage | null;
  createdAt: string;
};

type ArtifactData = {
  lang: string;
  content: string;
};

type TokenUsage = {
  input: number;
  output: number;
};

type ModelInfo = {
  id: string;
  name: string;
  provider: string;
};
```

---

## 5. API 设计

### 5.1 REST Endpoints

所有 REST 返回 `{ data: T }` 或 `{ error: string }`。

| Method | Path | Body | Response |
|--------|------|------|----------|
| `GET` | `/api/sessions` | — | `{ data: Session[] }` |
| `POST` | `/api/sessions` | `{ projectId?: string }` | `{ data: Session }` |
| `GET` | `/api/sessions/:id` | — | `{ data: { session: Session, messages: Message[] } }` |
| `DELETE` | `/api/sessions/:id` | — | `204` |
| `GET` | `/api/projects` | — | `{ data: Project[] }` |
| `POST` | `/api/projects` | `{ name, description? }` | `{ data: Project }` |
| `GET` | `/api/projects/:id` | — | `{ data: { project: Project, files: ProjectFile[] } }` |
| `POST` | `/api/projects/:id/files` | multipart `file` | `{ data: ProjectFile }` |
| `DELETE` | `/api/projects/:id/files/:fid` | — | `204` |
| `GET` | `/api/models` | — | `{ data: ModelInfo[] }` |

### 5.2 SSE 聊天流

```
POST /api/chat/:sessionId
Content-Type: application/json
Body: { text: string, model: string, projectId?: string }

Response: text/event-stream
```

SSE 事件类型：

| Event | Payload | 说明 |
|-------|---------|------|
| `text_delta` | `{ content: string }` | 逐 token 文本 |
| `artifact_start` | `{ lang: string, position: number }` | artifact 代码块开始 |
| `artifact_end` | `{ lang: string, position: number }` | artifact 代码块结束 |
| `done` | `{ usage: { input: number, output: number } }` | 流结束 |
| `error` | `{ message: string }` | 错误中断 |

### 5.3 错误码

| Status | 场景 |
|--------|------|
| `400` | 参数校验失败 |
| `404` | 资源不存在 |
| `413` | 文件过大 |
| `422` | 文件类型不支持 |
| `500` | 服务内部错误 |
| `502` | LLM API 错误 |
| `504` | LLM 超时 |

---

## 6. 后端模块 TDD 规格

### 6.1 Provider 层 (`providers/`)

**接口定义：**

```typescript
interface ModelProvider {
  name: string;
  models: string[];
  chat(messages: Message[], options: ChatOptions): AsyncGenerator<SSEEvent>;
}

interface ChatOptions {
  model: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  projectFiles?: ProjectFile[];
}
```

#### Test: `ClaudeProvider`

| # | 测试场景 | 输入 | 预期 |
|---|---------|------|------|
| 1 | 基础对话 | `messages: [{role:'user', content:'hi'}]` | 返回 `text_delta` 事件序列，最后以 `done` 结束 |
| 2 | 系统提示 | `systemPrompt: "你是一个助手"` | API 请求体包含该 system prompt |
| 3 | 项目文件注入 | `projectFiles: [{filename:'a.ts', content:'...'}]` | system prompt 中包含文件内容摘要 |
| 4 | 模型参数传递 | `options: {maxTokens: 1000, temperature: 0.7}` | API 请求体包含对应参数 |
| 5 | API Key 缺失 | 环境变量无 API key | 抛出明确错误 |
| 6 | API 错误响应 | 模拟 429 返回 | 生成 `error` 事件 |
| 7 | 流中断 | 中途断开连接 | AsyncGenerator 正常终止，不抛异常 |
| 8 | artifact 产生 | 消息含代码块 | 流中包含 `artifact_start` + `artifact_end` 包裹的 token |

#### Test: `OpenAIProvider`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 基础对话 | 返回 `text_delta` → `done` |
| 2 | 模型映射 | `model: 'gpt-4o'` → 请求使用对应 OpenAI model name |
| 3 | API 错误 → SSE error 事件 | `error` 事件包含错误信息 |

#### Test: `DeepSeekProvider`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 基础对话 | 返回 `text_delta` → `done` |
| 2 | API 错误 → SSE error 事件 | 同上 |

---

### 6.2 AgentEngine (`agent/AgentEngine.ts`)

```typescript
class AgentEngine {
  constructor(
    contextBuilder: ContextBuilder,
    modelRouter: ModelRouter,
    streamHandler: StreamHandler
  ) {}

  async run(
    messages: Message[],
    options: ChatOptions,
    projectFiles: ProjectFile[]
  ): Promise<AsyncGenerator<SSEEvent>>;
}
```

#### Test: `AgentEngine`

| # | 测试场景 | 输入 | 预期 |
|---|---------|------|------|
| 1 | 基础运行 | 单条用户消息 + model | 返回 AsyncGenerator，依次 yield text_delta 和 done |
| 2 | 上下文组装 | messages + projectFiles | ContextBuilder.build() 被调用，传入 messages 和 files |
| 3 | 模型路由 | `model: 'claude-sonnet-4-6'` | ModelRouter.route() 返回 ClaudeProvider 实例 |
| 4 | 未知模型 | `model: 'unknown-model'` | 抛出明确错误 |
| 5 | 空消息 | `messages: []` | 抛出参数校验错误 |
| 6 | Provider 异常 | Provider.chat() 抛错 | AgentEngine 不吞异常，向上传播 |

#### Test: `ContextBuilder`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 仅用户消息 | 返回包含 systemPrompt + messages 的数组 |
| 2 | 包含项目文件 | systemPrompt 中包含文件名列表和内容摘要 |
| 3 | 包含历史消息 | 历史消息保留在上下文数组中 |
| 4 | 空文件列表 | systemPrompt 不含项目上下文 |

#### Test: `StreamHandler`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 逐 token 流转发 | 每个 provider yield 的事件被正确透传 |
| 2 | artifact 包裹 | 代码块被 `artifact_start` / `artifact_end` 包裹 |
| 3 | done 事件 | provider 结束后生成 `done` 事件含 token usage |
| 4 | 中断 | 消费者 break 循环时，AsyncGenerator 清理资源 |

---

### 6.3 服务层 (`services/`)

#### Test: `ChatService`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 发送消息 | 保存 user message → 调用 AgentEngine.run → 保存 assistant message → 返回 SSE 流 |
| 2 | 会话不存在 | 抛出 404 |
| 3 | 持久化时机 | done 事件后，assistant 消息已写入 DB |
| 4 | 消息顺序 | user message 的 createdAt < assistant message |

#### Test: `SessionService`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 创建会话 | 返回 Session 对象，id 非空 |
| 2 | 创建关联项目的会话 | session.projectId = 传入的 projectId |
| 3 | 获取会话列表 | 按 updated_at DESC 排序 |
| 4 | 获取会话详情 | 返回 session + 关联 messages |
| 5 | 删除会话 | session + 关联 messages 一并删除 |
| 6 | 删除不存在的会话 | 抛出 404 |

#### Test: `ProjectService`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 创建项目 | 返回 Project 对象 |
| 2 | 获取项目列表 | 返回所有 Project |
| 3 | 获取项目详情 | 返回 project + project_files |
| 4 | 上传文件 | 保存文件内容到 DB，返回 ProjectFile |
| 5 | 上传不支持的文件类型 | 抛出 422 |
| 6 | 上传超大文件 | 抛出 413（限制 1MB） |
| 7 | 删除文件 | 204 |
| 8 | 创建项目名称为空 | 抛出 400 |

#### Test: `CompactionService`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 未达阈值 | `shouldCompact(30条) → false` |
| 2 | 达到阈值 | `shouldCompact(51条) → true` |
| 3 | 压缩执行 | 最旧 30 条被替换为 1 条 assistant 摘要 + 保留最近 20 条 |
| 4 | 摘要内容 | 摘要消息包含被压缩消息的主题 |
| 5 | 策略可替换 | 实现 `CompactionStrategy` 接口的自定义策略可注入 |

---

### 6.4 Routes 层 (`routes/`)

#### Test: `POST /api/chat/:sessionId`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 正常请求 | 200, SSE Content-Type, 流式 body |
| 2 | text 为空 | 400 |
| 3 | model 为空 | 400 |
| 4 | sessionId 不存在 | 404 |
| 5 | SSE 事件格式 | 每行 `data: {...}\n\n` |

#### Test: `POST /api/sessions`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 无 projectId | 201, session.projectId = null |
| 2 | 带 projectId | 201, session.projectId 正确 |
| 3 | projectId 不存在 | 400 或自动创建 |

#### Test: `POST /api/projects/:id/files`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 上传 .ts 文件 | 201, mimeType = text/typescript |
| 2 | 上传 .md 文件 | 201, mimeType = text/markdown |
| 3 | 上传 .exe 文件 | 422 |
| 4 | 上传空文件 | 400 |
| 5 | 上传 > 1MB 文件 | 413 |

---

## 7. 前端模块 TDD 规格

### 7.1 Zustand Stores

#### Test: `chatStore`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 初始状态 | messages: [], isStreaming: false, error: null |
| 2 | sendMessage 乐观更新 | 用户消息立即进入 messages[] |
| 3 | sendMessage 开始 | isStreaming = true |
| 4 | SSE text_delta | 最后一条 assistant 消息 content 追加 |
| 5 | SSE artifact_start | 创建 artifact buffer |
| 6 | SSE artifact_end | artifact card 挂载到消息 |
| 7 | SSE done | isStreaming = false，完成 |
| 8 | SSE error | isStreaming = false，error 更新 |
| 9 | abortStream | isStreaming = false，已接收内容保留 |
| 10 | clearMessages | messages 清空 |

#### Test: `sessionStore`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 初始状态 | sessions: [], currentSessionId: null |
| 2 | newSession | sessions 新增，currentSessionId 设为新 id |
| 3 | newSession(projectId) | currentProjectId 设为 projectId |
| 4 | switchSession | currentSessionId 更新 |
| 5 | deleteSession | sessions 移除，若当前被删则 current 置 null |
| 6 | fetchSessions | 从 API 加载 sessions |

#### Test: `projectStore`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 初始状态 | projects: [], files: [] |
| 2 | fetchProjects | 从 API 加载 projects |
| 3 | openProject | 创建新 session + 获取项目文件 + 设置 currentProject |
| 4 | uploadFile | files 新增，API 调用 |
| 5 | deleteFile | files 移除，API 调用 |

#### Test: `modelStore`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 初始状态 | selectedModel 为默认模型 |
| 2 | setModel | selectedModel 更新 |

---

### 7.2 组件

#### Test: `ChatInput`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 空输入提交 | 不触发 sendMessage |
| 2 | 正常提交 | 调用 store.sendMessage(text) |
| 3 | 输入后清空 | 提交后 textarea 清空 |
| 4 | streaming 中提交 | 按钮 disabled |
| 5 | abort 按钮 | streaming 中可见，调用 store.abortStream() |
| 6 | Enter 提交 | 按 Enter（非 Shift+Enter）触发提交 |
| 7 | Shift+Enter | 换行，不提交 |
| 8 | 模型切换 | 调用 modelStore.setModel() |

#### Test: `MessageBubble`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 用户消息 | 显示用户图标，右对齐 |
| 2 | AI 消息 | 显示 AI 图标，左对齐 |
| 3 | markdown 渲染 | 代码块语法高亮，标题/列表正确渲染 |
| 4 | streaming 中 | 光标闪烁指示 |
| 5 | artifacts 渲染 | 消息下方挂载 ArtifactCard |

#### Test: `ArtifactCard`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 代码高亮 | TypeScript/JS/HTML/CSS 等高亮正确 |
| 2 | 语言标签 | 显示代码语言名称 |
| 3 | 展开/折叠 | 点击折叠按钮切换 |
| 4 | 默认展开 | 初次渲染为展开状态 |

#### Test: `ModelSelector`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 显示当前模型 | 默认模型名称显示 |
| 2 | 下拉列表 | 点击后显示所有可用模型，按 provider 分组 |
| 3 | 切换模型 | 选中后关闭下拉，store 更新 |

#### Test: `FileUpload`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 拖拽上传 | 拖入文件触发 uploadFile |
| 2 | 点击上传 | 点击打开文件选择器 |
| 3 | 支持的文件类型 | .ts .tsx .js .jsx .json .md .txt .py .go .rs |
| 4 | 不支持的类型 | 显示错误提示 |
| 5 | 上传进度 | 显示上传中状态 |

#### Test: `Sidebar`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 会话列表 | 显示所有 sessions，当前高亮 |
| 2 | 切换会话 | 点击触发 switchSession |
| 3 | 新对话按钮 | 点击触发 newSession |
| 4 | 删除会话 | 右键/更多菜单 → 删除 |
| 5 | 项目列表 | 显示所有 projects |

#### Test: `Layout`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 桌面布局 | Sidebar 左侧固定宽度，主内容区自适应 |
| 2 | 移动端 | Sidebar 隐藏，汉堡菜单切换 |
| 3 | 正确渲染子组件 | ChatView 在路由匹配时渲染 |

---

### 7.3 SSE 客户端 (`lib/sse.ts`)

#### Test: `createSSEConnection`

| # | 测试场景 | 预期 |
|---|---------|------|
| 1 | 正常连接 | 返回 ReadableStream |
| 2 | 解析 text_delta | 逐行解析，提取 JSON payload |
| 3 | 解析 artifact_start/end | 正确提取 lang 和 position |
| 4 | 解析 done | 流结束，返回 usage |
| 5 | 解析 error | 抛出包含 message 的错误 |
| 6 | 网络中断 | 抛出明确错误，不静默失败 |
| 7 | 中断连接 | 调用 abort，ReadableStream 取消 |

---

## 8. 前后端交互流

### 8.1 创建项目

```
前端 POST /api/projects { name }
  → 后端 INSERT projects
  → 返回 Project
  → projectStore.add()
```

### 8.2 上传文件

```
前端 POST /api/projects/:id/files (multipart)
  → 后端读文件内容，校验类型/大小
  → INSERT project_files
  → 返回 ProjectFile
  → projectStore.addFile()
```

### 8.3 聊天完整流程

```
1. 前端 POST /api/sessions { projectId? }
   → 后端 INSERT sessions
   → 返回 Session
   → sessionStore.newSession → 自动选中

2. 前端 POST /api/chat/:sessionId { text, model, projectId? }
   → 后端 ChatService
     ├─ 保存 user message 到 DB
     ├─ AgentEngine.run()
     │   ├─ ContextBuilder: system prompt + 历史 + 项目文件
     │   ├─ ModelRouter → Provider.chat()
     │   └─ StreamHandler: 标准化 SSE 事件
     └─ done 事件后保存 assistant message 到 DB

3. 前端 useChatStore
   ├─ 乐观更新 user message
   ├─ 逐行解析 SSE
   │   ├─ text_delta → append token 到 assistant message
   │   ├─ artifact_start → 创建 buffer
   │   ├─ artifact_end → artifact → ArtifactCard
   │   ├─ done → isStreaming = false
   │   └─ error → isStreaming = false, 显示错误
   └─ abort 时中断 fetch，保留已接收内容
```

### 8.4 切换会话

```
GET /api/sessions/:id
  → 返回 session + messages
  → chatStore.messages = loaded
  → sessionStore.currentSessionId = id
```

### 8.5 自动压缩

```
触发: 消息数 > 50 条 (CompactionService.shouldCompact)
执行: 取最旧 30 条 → LLM 生成摘要 → 替换为 1 条 assistant 消息
保留: 最近 20 条原始消息
```

---

## 9. 实现顺序

按 TDD 红-绿-重构节奏，分 7 个阶段：

### Phase 1: 基础设施
- [ ] monorepo 搭建 (pnpm workspace, tsconfig)
- [ ] SQLite schema + migration
- [ ] shared 类型定义
- [ ] Express app 骨架 + 错误处理中间件

### Phase 2: 模型 Provider 层
- [ ] `ModelProvider` 接口定义
- [ ] `ClaudeProvider` + 测试
- [ ] `OpenAIProvider` + 测试
- [ ] `DeepSeekProvider` + 测试
- [ ] `ModelRouter` + 测试

### Phase 3: Agent 引擎
- [ ] `ContextBuilder` + 测试
- [ ] `StreamHandler` + 测试
- [ ] `AgentEngine` + 测试

### Phase 4: 后端服务 + API
- [ ] `SessionService` + 测试 → routes
- [ ] `ProjectService` + 测试 → routes
- [ ] `FileService` + 测试 → routes
- [ ] `ChatService` + 测试 → SSE route
- [ ] `CompactionService` + 测试

### Phase 5: 前端基础
- [ ] Vite + React + Tailwind 搭建
- [ ] `Layout` + `Sidebar` + 路由
- [ ] SSE 客户端 (`lib/sse.ts`) + 测试

### Phase 6: 状态管理 + 聊天
- [ ] 4 个 Zustand Store + 测试
- [ ] `ChatInput` + `MessageBubble` + `MessageList` + `ChatView`
- [ ] `ModelSelector`

### Phase 7: 项目 + Artifact
- [ ] `ProjectSidebar` + `FileTree` + `FileUpload`
- [ ] `ArtifactCard` + `CodePreview`
- [ ] 端到端联调

---

## 10. 非功能约束

- 单文件上传 ≤ 1MB
- 支持的文本文件类型: `.ts .tsx .js .jsx .json .md .txt .py .go .rs .css .html .yaml .yml .toml`
- SSE 连接超时: 120s 无 token 自动断开
- 会话消息压缩阈值: 50 条，保留最近 20 条
- 前端 streaming buffer 最大 500K 字符

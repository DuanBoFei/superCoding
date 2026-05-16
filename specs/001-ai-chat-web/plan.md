# Implementation Plan: AI Chat Web

**Branch**: `001-ai-chat-web` | **Date**: 2026-05-16 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-ai-chat-web/spec.md`

## Summary

构建一个 web 端 AI 编程助手应用（类 claude.ai）。MVP 支持多模型对话（Claude/OpenAI/DeepSeek）、项目管理与文件上下文注入、Artifact 代码高亮渲染、会话管理、SSE 流式响应、长对话异步压缩。单用户模式。

技术方案核心策略：**复用 Claude Code 源码（claude-code-rev-main）中已验证的 Provider 调用、消息流处理、上下文构建、压缩编排等模块的设计模式，在不引入源码依赖的前提下适配为 web 端实现。**

## Technical Context

**Language/Version**: TypeScript 5.x (strict mode)
**Primary Dependencies**:
- Runtime: Node.js 24+
- Backend: Express.js, better-sqlite3
- LLM SDKs: @anthropic-ai/sdk, openai (OpenAI SDK)
- Frontend: React 18, Vite 5, Tailwind CSS 3, Zustand, highlight.js, marked
- Testing: vitest, @testing-library/react
- Monorepo: pnpm workspace

**Storage**: SQLite (better-sqlite3)，4 张表（projects / project_files / sessions / messages）
**Testing**: vitest（后端）+ @testing-library/react（前端），TDD 流程（红 → 绿 → 重构）
**Target Platform**: Linux/macOS/Windows 桌面浏览器（>=1024px 宽度）
**Project Type**: web-service（前后端分离 monorepo）
**Performance Goals**: 首 token 渲染 <3s（含 LLM API），token 渲染无感知卡顿（<50ms），会话切换 <1s
**Constraints**: 文件上传 ≤1MB，SSE 超时 120s，压缩阈值 50 条消息
**Scale/Scope**: 单用户 v1，3 个模型 provider，预期项目文件 <50 个

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Requirement | Status |
|-----------|------------|--------|
| I. TDD-First | 所有功能模块先写测试 → 用户批准 → 测试失败 → 再实现 | ✅ PASS — spec 含 26 个验收场景 + 60+ 单元测试 |
| II. Reuse-First | 优先复用/适配 Claude Code 源码中的已有实现，不新建 | ✅ PASS — 详见 §复用分析 |
| III. Module Isolation | 每层模块独立可测，通过接口通信 | ✅ PASS — Provider/Agent/Service/Route 分层 |
| IV. MVP Scope | v1 仅包含已确认的 MVP 范围，不提前实现 v2 功能 | ✅ PASS — spec 明确标注了 v2 边界 |
| V. Measurable Success | 成功标准可量化、用户可感知 | ✅ PASS — 6 项 SC 均为用户可感知指标 |

**Gate Result**: ✅ ALL PASS — 可进入 Phase 0

---

## 1. 项目文件结构

### 1.1 Monorepo 布局

```
superCoding/                              # pnpm workspace 根
├── package.json                          # pnpm workspace 定义
├── tsconfig.base.json                    # 共享 TypeScript 配置
├── pnpm-workspace.yaml
│
├── packages/
│   ├── shared/                           # 前后端共享（仅类型定义）
│   │   ├── package.json                  # name: @claude-web/shared
│   │   └── src/
│   │       ├── types.ts                  # 核心类型：Project, Session, Message, ArtifactData, TokenUsage, ModelInfo
│   │       └── sse-events.ts             # SSE 事件类型：SSEEvent 联合类型
│   │
│   ├── server/                           # 后端服务
│   │   ├── package.json                  # name: @claude-web/server
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts                  # 入口：启动 Express 服务
│   │       ├── app.ts                    # Express app 装配（中间件、路由挂载）
│   │       │
│   │       ├── routes/
│   │       │   ├── chat.ts               # POST /api/chat/:sessionId — SSE 流式聊天
│   │       │   ├── sessions.ts           # GET/POST/DELETE /api/sessions
│   │       │   ├── projects.ts           # GET/POST /api/projects
│   │       │   └── files.ts              # POST/DELETE /api/projects/:id/files
│   │       │
│   │       ├── services/
│   │       │   ├── ChatService.ts        # 对话编排：保存消息 → AgentEngine → 返回 SSE 流
│   │       │   ├── SessionService.ts     # 会话 CRUD
│   │       │   ├── ProjectService.ts     # 项目 CRUD
│   │       │   ├── FileService.ts        # 文件存储 + 类型/大小校验
│   │       │   └── CompactionService.ts  # 压缩检查 + 策略接口
│   │       │
│   │       ├── providers/                # LLM Provider 抽象层
│   │       │   ├── types.ts              # ModelProvider 接口 + ChatOptions
│   │       │   ├── claude.ts             # ClaudeProvider (via @anthropic-ai/sdk)
│   │       │   ├── openai.ts             # OpenAIProvider (via openai SDK)
│   │       │   ├── deepseek.ts           # DeepSeekProvider (OpenAI-compatible API)
│   │       │   └── router.ts             # ModelRouter: 根据 model name 分发 provider
│   │       │
│   │       ├── agent/
│   │       │   ├── AgentEngine.ts        # 核心编排：ContextBuilder → ModelRouter → StreamHandler
│   │       │   ├── ContextBuilder.ts     # 上下文组装：system prompt + 历史 + 项目文件
│   │       │   └── StreamHandler.ts      # SSE 事件标准化：text_delta / artifact_start / artifact_end / done / error
│   │       │
│   │       └── db/
│   │           ├── connection.ts         # better-sqlite3 连接管理
│   │           ├── schema.ts             # SQL schema DDL + 初始迁移
│   │           └── migrations/           # 后续迁移文件
│   │
│   └── web/                              # 前端 SPA
│       ├── package.json                  # name: @claude-web/web
│       ├── vite.config.ts
│       ├── tailwind.config.ts
│       ├── index.html
│       └── src/
│           ├── main.tsx                  # React 入口
│           ├── App.tsx                   # 路由 + Layout
│           ├── pages/
│           │   ├── ChatPage.tsx          # 默认聊天页
│           │   └── ProjectPage.tsx       # 项目详情页
│           ├── components/
│           │   ├── chat/
│           │   │   ├── ChatView.tsx      # 聊天主容器（消息列表 + 输入框）
│           │   │   ├── MessageList.tsx   # 虚拟滚动消息列表
│           │   │   ├── MessageBubble.tsx # 单条消息渲染（markdown）
│           │   │   ├── ChatInput.tsx     # 输入框 + 发送/中断 + ModelSelector
│           │   │   └── ModelSelector.tsx # 模型下拉选择
│           │   ├── artifact/
│           │   │   ├── ArtifactCard.tsx  # Artifact 卡片容器（流式渲染 + 折叠）
│           │   │   └── CodePreview.tsx   # 语法高亮（highlight.js）
│           │   ├── project/
│           │   │   ├── ProjectSidebar.tsx# 项目侧边栏
│           │   │   ├── FileTree.tsx      # 文件树
│           │   │   └── FileUpload.tsx    # 文件上传（拖拽 + 点击）
│           │   └── layout/
│           │       ├── Sidebar.tsx       # 左侧边栏（会话列表 + 项目列表）
│           │       └── Layout.tsx        # 桌面端布局骨架
│           ├── stores/
│           │   ├── chatStore.ts          # 聊天状态 + SSE 消费
│           │   ├── sessionStore.ts       # 会话管理
│           │   ├── projectStore.ts       # 项目管理
│           │   └── modelStore.ts         # 模型选择
│           └── lib/
│               ├── api.ts                # REST API 客户端（fetch 封装）
│               └── sse.ts                # SSE 连接管理（ReadableStream 解析）
```

### 1.2 测试文件结构

```
packages/server/src/
├── providers/
│   └── __tests__/
│       ├── claude.test.ts
│       ├── openai.test.ts
│       ├── deepseek.test.ts
│       └── router.test.ts
├── agent/
│   └── __tests__/
│       ├── AgentEngine.test.ts
│       ├── ContextBuilder.test.ts
│       └── StreamHandler.test.ts
├── services/
│   └── __tests__/
│       ├── ChatService.test.ts
│       ├── SessionService.test.ts
│       ├── ProjectService.test.ts
│       ├── FileService.test.ts
│       └── CompactionService.test.ts
└── routes/
    └── __tests__/
        ├── chat.test.ts
        ├── sessions.test.ts
        └── files.test.ts

packages/web/src/
├── stores/
│   └── __tests__/
│       ├── chatStore.test.ts
│       ├── sessionStore.test.ts
│       ├── projectStore.test.ts
│       └── modelStore.test.ts
├── components/
│   └── __tests__/
│       ├── ChatInput.test.tsx
│       ├── MessageBubble.test.tsx
│       ├── ArtifactCard.test.tsx
│       ├── ModelSelector.test.tsx
│       ├── FileUpload.test.tsx
│       ├── Sidebar.test.tsx
│       └── Layout.test.tsx
└── lib/
    └── __tests__/
        └── sse.test.ts
```

---

## 2. 核心功能数据流向

### 2.1 聊天完整链路

```
┌─ 浏览器 ─────────────────────────────────────────────────────────┐
│                                                                    │
│   ChatInput ──→ useChatStore.sendMessage(text)                    │
│       │                                                            │
│       ├─ 1. 乐观更新：push user message → messages[]              │
│       │                                                            │
│       ├─ 2. POST /api/chat/:sessionId                             │
│       │      body: { text, model, projectId }                     │
│       │                                                            │
│       └─ 3. SSE ReadableStream 逐行解析 ─┐                        │
│            text_delta  → append token     │                        │
│            artifact_*  → render card      │ streaming              │
│            done        → finish           │                        │
│                          └────────────────┘                        │
└────────────────────────────────────────────────────────────────────┘
                          │ HTTP POST
                          ▼
┌─ Express Server ──────────────────────────────────────────────────┐
│                                                                    │
│   POST /api/chat/:sessionId                                       │
│       │                                                            │
│       ├─ 校验: sessionId 存在、text/model 非空                    │
│       │                                                            │
│       ▼                                                            │
│   ChatService.send()                                              │
│       │                                                            │
│       ├─ 1. 保存 user message → DB (messages 表)                  │
│       │                                                            │
│       ├─ 2. 读取历史消息 (从 messages 表)                         │
│       ├─ 3. 读取项目文件 (projectId 有值时)                       │
│       │                                                            │
│       ▼                                                            │
│   AgentEngine.run(messages, options, projectFiles)                │
│       │                                                            │
│       ├─ ContextBuilder.build()                                    │
│       │   ├─ 构建 system prompt（按 provider 适配）               │
│       │   ├─ 注入历史消息（统一 Message 格式）                    │
│       │   ├─ 注入项目文件（截断 4000 字符/文件，总量 ≤40%）      │
│       │   └─ 注入 artifact 标记格式指引                           │
│       │                                                            │
│       ├─ ModelRouter.route(model) → Provider 实例                 │
│       │   ├─ model 映射到 provider（claude→Claude, gpt→OpenAI）   │
│       │   └─ 返回实现 ModelProvider 接口的实例                    │
│       │                                                            │
│       └─ StreamHandler.process(provider.chat(messages, options))   │
│           ├─ 包装 AsyncGenerator<SSEEvent>                        │
│           ├─ 解析 artifact 标记 → artifact_start / artifact_end   │
│           ├─ 透传 text_delta                                      │
│           └─ 生成 done / error 事件                               │
│       │                                                            │
│       ▼                                                            │
│   ChatService 输出 SSE 流                                         │
│       │                                                            │
│       └─ done 事件后: 保存 assistant message → DB                 │
│                                                        │           │
│   POST /api/chat 响应    ← SSETransport 透传              │           │
│       │                              │                                │
│       ▼                              ▼                                │
│   req.write('event: text_delta\n')   LLM Provider API (Claude/OpenAI)│
│   req.write('data: {"content":"你"}\n\n')                           │
│   ...                                                                 │
└──────────────────────────────────────────────────────────────────────┘
```

### 2.2 压缩异步流程

```
用户发送第 51 条消息
  │
  ├─ ChatService.send()
  │   ├─ 使用未压缩的完整上下文 → AgentEngine → SSE（不阻塞）
  │   └─ 异步触发：
  │       CompactionService.compact(sessionId)
  │         ├─ shouldCompact(51) → true
  │         ├─ 取最旧 30 条消息
  │         ├─ 调 LLM（小模型/低成本）生成摘要
  │         ├─ 替换 DB：DELETE 旧 30 条 → INSERT 1 条 assistant 摘要
  │         └─ 下次消息使用压缩后的上下文
  │
  └─ 如果上一次压缩尚未完成 → 跳过本次
```

### 2.3 项目文件注入流程

```
POST /api/chat { projectId: "p1" }
  │
  ├─ ChatService → 检测 projectId
  ├─ ProjectService.getFiles("p1") → ProjectFile[]
  │
  └─ AgentEngine.run(projectFiles)
      └─ ContextBuilder.build()
          ├─ 计算 context window 的 40%
          ├─ 按文件大小排序，小文件优先完整保留
          ├─ 逐文件追加到 system prompt:
          │   <project_file name="xxx.ts">
          │   file_content_truncated_to_4000_chars
          │   [内容已截断]
          │   </project_file>
          └─ 总注入量 < 40% context window
```

### 2.4 跨模型切换流程

```
ModelSelector.onChange("gpt-4o")
  │
  ├─ modelStore.setModel("gpt-4o")
  │
  └─ 下次 sendMessage:
      ├─ 请求 body: { model: "gpt-4o", ... }
      ├─ ModelRouter.route("gpt-4o") → OpenAIProvider
      ├─ ContextBuilder 根据 provider 类型动态调整:
      │   - 切换 system prompt 模板
      │   - 调整 artifact 标记格式指引
      │   - 保持历史消息格式兼容
      └─ 历史消息以统一 Message 格式存储，Provider.chat() 内转换
```

---

## 3. 从 Claude Code 源码复用分析

### 3.1 复用优先级矩阵

| 源码模块 | 复用程度 | 方式 | 说明 |
|---------|---------|------|------|
| `src/services/api/claude.ts` | **High** | 设计模式适配 | Streaming API 调用模式、错误处理、token usage 提取 |
| `src/types/message.ts` | **High** | 类型映射 | Message/UserMessage/AssistantMessage 类型 → 简化为 shared types |
| `src/utils/messages.ts` | **High** | 逻辑适配 | normalizeMessagesForAPI → 多 provider 消息格式转换 |
| `src/services/compact/compact.ts` | **Medium** | 策略提取 | 压缩编排逻辑 → CompactionStrategy 接口 |
| `src/utils/context.ts` | **Medium** | 常量+逻辑复用 | context window 管理、token 限制常量 |
| `src/utils/tokenBudget.ts` | **Medium** | 逻辑复用 | Token 预算计算 → 文件截断保护 |
| `src/services/tokenEstimation.ts` | **Low** | 概念参考 | 仅用于压缩阈值判断，不需要精确 token 计数 |
| `src/constants/prompts.ts` | **Low** | 片段提取 | 仅提取 artifact 标记格式指引的 prompt 片段 |
| `src/components/*` | **None** | — | Ink 终端 UI，与 React web UI 完全不同 |
| `src/bridge/*` | **None** | — | IDE 集成，本项无此需求 |
| `src/tools/*` | **None** | — | 工具执行系统为 v2 范围 |
| `src/coordinator/*` | **None** | — | 多 agent 编排为 v2 范围 |

### 3.2 关键复用详情

#### (A) Provider API 调用模式 — 从 `claude.ts` 适配

源码模式（`src/services/api/claude.ts`）：

```
- 使用 @anthropic-ai/sdk 的 stream API
- 标准化消息格式 (normalizeMessagesForAPI)
- 提取 usage 信息 (tokenCountFromLastAPIResponse)
- 错误处理和 APIError 分类
```

我们的适配：

```typescript
// packages/server/src/providers/types.ts
interface ModelProvider {
  name: string;
  models: string[];
  chat(messages: Message[], options: ChatOptions): AsyncGenerator<SSEEvent>;
}

// ClaudeProvider / OpenAIProvider / DeepSeekProvider
// 各自实现 chat()，内部调用对应 SDK
// 统一输出 SSEEvent 的 AsyncGenerator
```

**不复用源码的原因**：源码的 `claude.ts` 包含大量 Anthropic 特有逻辑（Bedrock、OAuth、GrowthBook AB、prompt cache detection），我们只需要核心 streaming 调用模式。

#### (B) 消息格式统一 — 从 `messages.ts` 适配

源码模式（`src/utils/messages.ts`）：

```
- normalizeMessagesForAPI(): 将内部 Message → SDK MessageParam
- createUserMessage(): 构造用户消息
- getLastAssistantMessage(): 获取最后一条 assistant 消息
```

我们的适配：

```typescript
// packages/server/src/providers/claude.ts
// chat() 内部：shared Message[] → @anthropic-ai/sdk MessageParam[]
// 仅做字段映射：role/content 直接对应

// packages/server/src/providers/openai.ts
// chat() 内部：shared Message[] → OpenAI SDK ChatCompletionMessageParam[]
// session.messages 可能包含 artifacts，OpenAI format 忽略该字段
```

#### (C) 压缩编排 — 从 `compact.ts` 适配

源码模式（`src/services/compact/compact.ts`）：

```
- 计算压缩边界
- 调 LLM 生成摘要
- 替换消息列表
- pre/post compact hooks
```

我们的适配：

```typescript
// packages/server/src/services/CompactionService.ts
interface CompactionStrategy {
  shouldCompact(messages: Message[]): boolean;
  compact(messages: Message[]): Promise<Message[]>;
}

class FixedCountCompaction implements CompactionStrategy {
  threshold = 50;
  compactCount = 30;
  keepCount = 20;

  shouldCompact(msgs) { return msgs.length > this.threshold; }
  compact(msgs) {
    // 取 msgs[0..30] → LLM 摘要 → [摘要, ...msgs.slice(-20)]
  }
}
```

**不复用源码的原因**：源码的 compact 涉及大量的 session transcript 持久化、hook 系统、agent fork、文件缓存等。我们只需要核心策略。

#### (D) Context Window 管理 — 从 `context.ts` 适配

源码模式的常量可以直接参考：

```
- MODEL_CONTEXT_WINDOW_DEFAULT = 200_000
- COMPACT_MAX_OUTPUT_TOKENS = 20_000
- getContextWindowForModel()
```

我们的使用：文件注入时计算 40% 上限 = `getContextWindowForModel(model) * 0.4`。

### 3.3 不复用的模块

| 模块 | 不复用原因 |
|------|-----------|
| `ink/` (React-for-terminal) | Web UI 用 React DOM，不是 Ink |
| `bridge/` (IDE 通信) | 本项目为独立 web 应用 |
| `coordinator/` (多 agent) | v2 范围 |
| `tools/` (80+ 工具) | v2 范围 |
| `hooks/` (Hook 系统) | v2 范围 |
| `bun:bundle` (特性门控) | 仅 Bun 支持，我们不依赖特性门控 |
| `OTel` (可观测性) | v1 不需要分布式追踪 |
| `GrowthBook` (AB 测试) | v1 不需要 |

---

## 4. 依赖情况

### 4.1 后端依赖

```json
{
  "dependencies": {
    "@anthropic-ai/sdk": "^0.39.0",     // Claude API
    "openai": "^4.0.0",                  // OpenAI API (GPT + DeepSeek via OpenAI-compatible)
    "express": "^4.21.0",                // HTTP 框架
    "better-sqlite3": "^11.0.0",         // SQLite
    "uuid": "^10.0.0",                   // ID 生成
    "zod": "^3.23.0",                    // 请求参数校验
    "multer": "^1.4.5-lts.1"            // multipart 文件上传
  },
  "devDependencies": {
    "vitest": "^2.0.0",
    "@types/express": "^5.0.0",
    "@types/better-sqlite3": "^7.6.0",
    "@types/multer": "^1.4.0",
    "@types/uuid": "^10.0.0"
  }
}
```

### 4.2 前端依赖

```json
{
  "dependencies": {
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "react-router-dom": "^6.26.0",       // 路由
    "zustand": "^4.5.0",                 // 状态管理
    "highlight.js": "^11.10.0",          // 代码高亮
    "marked": "^14.0.0",                 // Markdown 渲染
    "dompurify": "^3.1.0"                // XSS 防护
  },
  "devDependencies": {
    "vite": "^5.4.0",
    "@vitejs/plugin-react": "^4.3.0",
    "tailwindcss": "^3.4.0",
    "autoprefixer": "^10.4.0",
    "postcss": "^8.4.0",
    "vitest": "^2.0.0",
    "@testing-library/react": "^16.0.0",
    "@testing-library/jest-dom": "^6.5.0",
    "jsdom": "^25.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@types/dompurify": "^3.0.0"
  }
}
```

### 4.3 Monorepo 根依赖

```json
{
  "devDependencies": {
    "typescript": "^5.6.0"
  }
}
```

### 4.4 DeepSeek 处理

DeepSeek API 使用 OpenAI 兼容格式，**不引入额外 SDK**。`DeepSeekProvider` 复用 `openai` SDK，仅修改 `baseURL` 和 `apiKey` 配置。

---

## 5. 风险点与缓解措施

| # | 风险 | 严重度 | 影响 | 缓解措施 |
|---|------|--------|------|---------|
| R1 | **LLM 不遵循 artifact 标记格式** | **High** | 代码块无法流式渲染为 Artifact 卡片 | spec 已设计兜底：前端 markdown 代码块正常高亮显示。每个 provider 的 system prompt 针对性优化标记格式指引。v1 接受兜底行为，非阻塞 |
| R2 | **多 Provider 消息格式不一致** | **Medium** | 切换模型时上下文丢失或格式错误 | 统一 Message 格式存储（shared types）；各 Provider adapter 独立做格式转换；StreamHandler 统一输出 SSE |
| R3 | **SSE 代理/防火墙中断连接** | **Medium** | 用户端突然断流 | 前端 SSE client 实现重连机制，重连时携带最后接收的 token 位置；v1 暂不支持断点续传，仅重试整条消息 |
| R4 | **DeepSeek API 兼容性变化** | **Medium** | DeepSeekProvider 不可用 | DeepSeek 使用 OpenAI 兼容格式，兼容性高；若有 breaking change，可快速降级为仅支持 Claude + OpenAI |
| R5 | **压缩异步执行时数据库锁冲突** | **Low** | 压缩写入与正常消息保存竞争 | better-sqlite3 在单连接下串行化 WAL 写入；压缩使用独立事务，失败不影响主流程 |
| R6 | **大文件上传导致 context window 溢出** | **Low** | LLM API 返回 400 context length error | 截断保护（4000 字符/文件 + 总量 ≤40% window）；ContextBuilder 有明确限制逻辑 |
| R7 | **SQLite 并发写入瓶颈** | **Low** | 单用户 v1 无并发压力 | 单用户场景下 SQLite 性能充足；v2 多租户时可迁移至 PostgreSQL |

---

## 6. Phase 0: Research

### 6.1 研究任务

| # | 任务 | 问题 | 研究方法 |
|---|------|------|---------|
| RT1 | Artifact 标记在各模型中的遵循率 | Claude/OpenAI/DeepSeek 对 `<artifact>` 标记的遵循程度如何？ | 用统一 prompt 在三个模型上测试标记遵循率 |
| RT2 | DeepSeek OpenAI 兼容模式验证 | DeepSeek 的 OpenAI 兼容 API 是否完全支持 streaming？ | 用 openai SDK 连接 DeepSeek endpoint 做端到端测试 |
| RT3 | SQLite WAL 模式下的写入性能 | 单连接串行写入 + 压缩异步写入是否会互锁？ | 技术文档研究 + 基准测试 |

### 6.2 研究结论

（在 `research.md` 中填充，executed during implementation）

---

## 7. Phase 1: Design

### 7.1 数据模型

（详见 `data-model.md`，从 spec.md §4 和 brainstorming 设计补充实现细节）

### 7.2 API 契约

（详见 `contracts/` 目录，从 spec.md §5 生成 OpenAPI 样式的接口定义）

### 7.3 快速启动

（详见 `quickstart.md`）

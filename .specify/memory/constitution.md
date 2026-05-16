# Claude Web Constitution

**Version**: 1.0.0 | **Ratified**: 2026-05-16 | **Last Amended**: 2026-05-16

## Core Principles

### I. TDD-First (NON-NEGOTIABLE)

所有功能模块遵循 TDD 流程：先写测试 → 用户批准 → 测试失败（RED）→ 实现（GREEN）→ 重构（REFACTOR）。

- 单元测试覆盖所有 providers、services、agent engine、stores
- 组件测试覆盖所有用户交互路径
- 每个验收场景对应至少一个自动化测试

### II. Reuse-First

优先复用/适配 Claude Code 源码（claude-code-rev-main）中已验证的设计模式和逻辑，不新建已有实现。

- 源码中存在的 Provider 调用模式、消息格式转换、压缩编排逻辑应适配复用
- 仅当源码实现与 web 场景不兼容时才新建（如 UI 层、数据库层）
- 需要记录复用决策和适配理由

### III. Module Isolation

每层模块独立可测，通过明确接口通信。

- Provider 层：统一的 `ModelProvider` 接口，每个实现独立测试
- Service 层：每个 Service 通过依赖注入获取依赖
- Route 层：仅做参数校验和响应格式化，不包含业务逻辑
- Agent 层：ContextBuilder / ModelRouter / StreamHandler 独立可替换

### IV. MVP Scope Discipline

v1 严格限制在 spec 已确认的 MVP 范围。不提前实现 v2 功能。

- MVP：对话、项目文件、Artifact、会话管理、多模型、压缩
- 非 MVP（v2）：用户认证、跨会话记忆、工具执行、MCP 集成、插件、团队协作
- 架构预留扩展点但不提前实现

### V. Measurable Success

成功标准必须可量化、用户可感知。

- 首 token 渲染 <3s（含网络 + LLM 首 token）
- Token 渲染无感知卡顿 (<50ms)
- 会话切换 <1s
- Artifact 渲染正确率 100%
- 压缩后 AI 仍能回答早期话题

## Technical Constraints

- 运行时：Node.js 24+，不使用 Bun 特有特性（`bun:bundle`）
- 数据库：SQLite (better-sqlite3)，单连接 WAL 模式
- 前端：桌面端优先 (>=1024px)，不实现移动端
- 安全：API Key 通过环境变量注入，不存数据库
- 文件上传：≤1MB，仅支持白名单内文本文件类型

## Development Workflow

- 按 speckit 流程推进：constitution → specify → clarify → plan → tasks → implement
- 每个 Phase 完成后更新 `specs/001-ai-chat-web/` 下对应文档
- TDD 红-绿-重构循环严格在每个模块执行

## Governance

- 本宪章优先于所有其他开发实践
- 所有 PR/变更必须验证与宪章的一致性
- 宪章修订需要文件化、记录修订理由和影响
- 如宪章约束与实现需求冲突，必须先修订宪章，不可绕过

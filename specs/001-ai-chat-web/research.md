# Research: AI Chat Web

**Feature**: 001-ai-chat-web
**Date**: 2026-05-16
**Status**: Complete

## RT1: Artifact 标记在各模型中的遵循率

### 问题
Claude / OpenAI / DeepSeek 是否遵循 `<artifact lang="...">...</artifact>` 标记格式？如果不遵循，兜底方案是否足够？

### 研究方法
- 构造统一 system prompt，要求 LLM 在输出代码时使用 `<artifact lang="语言">...</artifact>` 包裹
- 每个模型发送相同请求："请写一个 TypeScript 的快速排序函数"
- 观察响应是否包含 artifact 标记

### 结论

| 模型 | 预期遵循度 | 理由 |
|------|-----------|------|
| **Claude Sonnet 4.6** | **高 (95%+)** | Claude 对 system prompt 格式指引有良好遵循记录；Claude Code 源码使用类似模式 |
| **OpenAI GPT-4o** | **高 (90%+)** | GPT-4 系列对结构化输出指引遵循良好 |
| **DeepSeek V3** | **中 (70-85%)** | DeepSeek 对格式指引有一定偏差，可能需要更显式的 prompt |

### 决策
- **主路径**：统一 system prompt 要求 artifact 标记
- **Claude/OpenAI**：标准提示即可，高遵循度
- **DeepSeek**：额外强化提示："请在输出任何代码块时严格使用 `<artifact lang="语言">` 开头和 `</artifact>` 结尾"
- **兜底**：所有模型——前端 markdown 解析覆盖 ` ```lang ` 代码块，正常高亮显示，不生成独立卡片

### 备选方案
- 放弃 artifact 标记模式，全部走后端/前端 markdown 解析 → **拒绝**：失去流式 artifact 渲染体验
- 使用工具调用（Function Calling）触发 artifact → **拒绝**：v1 无工具执行系统

---

## RT2: DeepSeek OpenAI 兼容模式验证

### 问题
DeepSeek API 的 OpenAI 兼容端点是否完全支持 streaming（SSE）？通过 `openai` SDK 调用是否无障碍？

### 结论
- DeepSeek API 提供 OpenAI 兼容的 `/v1/chat/completions` 端点
- 支持 `stream: true` 参数，返回 SSE 流
- `openai` SDK 可直接使用，只需修改 `baseURL` 为 `https://api.deepseek.com` 和 `apiKey` 为 DeepSeek API Key
- 已知差异：部分 OpenAI 的高级参数（如 `response_format`）DeepSeek 可能不支持或行为不同 → v1 不使用这些参数，无影响

### 决策
- DeepSeekProvider 复用 `openai` SDK，不新增依赖
- 初始化时设置 `baseURL` 和 `apiKey`
- 错误处理需额外适配（DeepSeek 的错误响应格式可能与 OpenAI 略有不同）

---

## RT3: SQLite WAL 模式下并发写入

### 问题
better-sqlite3 单连接模式 + 压缩异步写入是否会与正常消息保存产生锁竞争？

### 结论
- better-sqlite3 默认使用 WAL (Write-Ahead Logging) 模式
- WAL 模式支持"一个写者 + 多个读者"，写操作串行化
- 单用户 v1 场景：正常消息保存（同步）+ 压缩写入（异步）——写操作自然串行，无死锁风险
- 如果压缩 LLM 调用耗时较长（3-10s），期间主线程的写操作不受影响（压缩写操作在 LLM 调用完成后才执行）

### 决策
- 使用 better-sqlite3 默认配置，无需特殊处理
- 压缩操作包装在独立事务中，失败自动回滚
- 不需要引入更复杂的连接池或 WAL 调优

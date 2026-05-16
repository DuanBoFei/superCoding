# Feature Specification: AI Chat Web

**Feature Branch**: `001-ai-chat-web`
**Created**: 2026-05-16
**Status**: Draft
**Input**: User description: "构建一个 web 端 AI 编程助手应用（类 claude.ai），MVP 支持多模型对话、项目文件上下文注入、Artifact 代码高亮渲染、会话管理、SSE 流式响应、自动上下文压缩。单用户模式。"

## User Scenarios & Testing *(mandatory)*

### User Story 1 — 基础 AI 对话 (Priority: P1)

用户打开应用后，系统自动创建一个默认会话，用户立即可以开始与 AI 对话。输入问题，AI 以流式方式逐字返回回复。这是应用最核心的价值链路。

**Why this priority**: 对话是应用存在的理由。没有对话，其他所有功能（项目、artifact、多模型）都没有载体。

**Independent Test**: 打开首页 → 输入消息 → 观察 AI 流式回复。无需项目、无需手动创建会话，即可完整验证对话链路。

**Acceptance Scenarios**:

1. **Given** 用户首次打开应用（无历史会话），**When** 页面加载完成，**Then** 系统自动创建默认会话，用户可直接输入消息
2. **Given** 用户已有历史会话，**When** 打开应用，**Then** 自动恢复上次使用的会话，显示完整消息历史
3. **Given** 用户在输入框输入"你好"并提交，**When** 消息发送，**Then** AI 回复以逐 token 流式出现在消息列表底部
4. **Given** AI 正在流式回复中，**When** 回复尚未完成，**Then** 输入框提交按钮变为"中断"按钮，用户可见流式光标指示
5. **Given** AI 正在流式回复中，**When** 用户点击"中断"，**Then** 流停止，已接收的内容保留在对话中
6. **Given** 用户提交了空消息（纯空格），**When** 点击提交，**Then** 消息不被发送，无网络请求

---

### User Story 2 — 项目管理与文件上下文 (Priority: P2)

用户可以创建项目，上传代码文件到项目中。在与 AI 对话时，系统将项目文件内容全量注入 system prompt（每个文件截断到 4000 字符，总注入量不超过模型 context window 的 40%），AI 能够引用文件内容回答问题。小文件优先保留完整性；超截断的文件尾部标注 `[内容已截断]`。

**Why this priority**: 项目上下文是"编程助手"区别于通用聊天机器人的关键能力。没有项目上下文，AI 无法理解用户代码。

**Independent Test**: 创建项目 → 上传一个 .ts 文件 → 关联项目的会话中提问"这个文件做了什么？" → AI 回复引用文件内容。

**Acceptance Scenarios**:

1. **Given** 用户在侧边栏点击"新建项目"，**When** 输入项目名称并确认，**Then** 项目出现在项目列表中
2. **Given** 用户进入某个项目，**When** 上传一个 .ts 文件，**Then** 文件出现在项目文件树中，显示文件名和类型
3. **Given** 用户进入项目并开始新对话，**When** 提问"分析我的项目"，**Then** AI 回复中引用了上传文件的内容
4. **Given** 用户上传了一个 8000 字符的 .ts 文件，**When** 发送消息时 context 组装，**Then** 文件内容截断到 4000 字符，尾部标注 `[内容已截断]`
5. **Given** 项目包含大量文件导致总注入内容超过 context window 40%，**When** context 组装，**Then** 优先保留小文件完整，大文件截断，总量控制在 40% 以内
6. **Given** 用户拖拽 .exe 文件到上传区，**When** 文件被接收，**Then** 系统拒绝上传并提示"不支持的文件类型"
7. **Given** 用户上传超过 1MB 的文件，**When** 上传请求发起，**Then** 系统拒绝并提示"文件大小超过限制"

---

### User Story 3 — Artifact 代码渲染 (Priority: P3)

系统通过 system prompt 引导 LLM 用 `<artifact lang="语言">...</artifact>` 标记包裹代码块。StreamHandler 解析标记生成 `artifact_start` / `artifact_end` SSE 事件，前端流式渲染 Artifact 卡片并支持语法高亮。若 LLM 未按标记输出（直接使用 \`\`\` 代码块），前端在 markdown 渲染时正常高亮显示，不生成独立卡片。

**Why this priority**: 代码高亮是编程助手体验的差异化点，但不阻塞核心对话链路。可以在对话功能完成后叠加。

**Independent Test**: 在对话中请求"写一个 TypeScript 排序函数" → AI 回复包含代码（artifact 标记） → 代码以高亮 Artifact 卡片展示，流式渲染，可折叠。

**Acceptance Scenarios**:

1. **Given** AI 流式回复中包含 `<artifact lang="typescript">` 标记，**When** SSE 事件到达前端，**Then** Artifact 卡片即时渲染，代码逐 token 追加显示
2. **Given** AI 回复包含多个 artifact 标记块，**When** 回复完成，**Then** 每个 artifact 各自渲染为独立卡片
3. **Given** Artifact 卡片已渲染，**When** 用户点击折叠按钮，**Then** 代码区收起，再次点击展开
4. **Given** Artifact 卡片默认状态，**When** 首次渲染，**Then** 卡片处于展开状态
5. **Given** LLM 未按 artifact 标记输出（直接使用 \`\`\` 代码块），**When** 前端渲染 markdown，**Then** 代码以正常 markdown 代码块高亮显示，不生成独立卡片（兜底行为）

---

### User Story 4 — 会话管理 (Priority: P4)

用户可以创建多个独立会话，切换会话查看不同对话历史，删除不需要的会话。

**Why this priority**: 会话管理让用户能组织多轮对话，但不阻塞核心对话链路。P1 已通过默认会话保证了可用性。

**Independent Test**: 创建 3 个会话 → 分别对话 → 切换会话验证历史加载 → 删除一个会话验证列表更新。

**Acceptance Scenarios**:

1. **Given** 用户在侧边栏点击"新对话"，**When** 创建完成，**Then** 新会话出现在会话列表顶部，自动切换为新会话
2. **Given** 用户正在会话 A 中，**When** 点击侧边栏会话 B，**Then** 主区域加载会话 B 的完整消息历史
3. **Given** 用户右键会话，**When** 选择"删除"，**Then** 会话从列表中移除；若被删的是当前会话，自动切换到另一个会话
4. **Given** 用户打开应用，**When** 页面加载，**Then** 会话列表按最近更新时间排序

---

### User Story 5 — 多模型切换 (Priority: P5)

用户可以在同一会话中自由切换 AI 模型（Claude、OpenAI、DeepSeek）。切换后历史消息完整保留——消息以统一的 Message 格式存储，由各 Provider 的 adapter 转换为对应 API 格式。ContextBuilder 根据当前模型动态调整 system prompt。StreamHandler 统一各 provider 的输出为标准化 SSE 事件。

**Why this priority**: 多模型是差异化价值，但单模型（P1）已能覆盖核心对话场景。

**Independent Test**: 默认使用 Claude → 对话 → 中途切换到 OpenAI → 继续对话 → 确认历史消息完整、新回复来自新模型。

**Acceptance Scenarios**:

1. **Given** 用户在输入框旁点击模型选择器，**When** 下拉菜单打开，**Then** 显示所有可用模型，按 provider 分组
2. **Given** 当前使用 Claude 模型且已有对话历史，**When** 用户切换到 OpenAI 的 GPT-4o 并发送新消息，**Then** 历史消息完整保留在上下文中，新回复由 GPT-4o 生成
3. **Given** 用户切换到新模型后，**When** 发送消息，**Then** 回复行为反映新模型特征，system prompt 根据当前 provider 动态适配
4. **Given** 不同模型的回复原始格式不同，**When** StreamHandler 处理后，**Then** 前端始终接收到统一的 SSE 事件格式

---

### User Story 6 — 长对话自动压缩 (Priority: P6)

当会话消息数超过 50 条时，系统在后台异步将最早的消息压缩为摘要，不阻塞用户当前消息的发送。用户当前消息使用未压缩的完整上下文，下次消息使用压缩后的上下文。

**Why this priority**: 压缩是"长对话可用"的基础设施，但 50 条消息的阈值意味着大多数日常对话不会触发。可在其他功能稳定后实现。

**Independent Test**: 创建会话 → 连续发送 51 条消息 → 验证最早的消息被摘要替换（下次消息时生效），AI 仍记得之前聊过的内容。

**Acceptance Scenarios**:

1. **Given** 会话中有 51 条消息，**When** 用户发送第 51 条消息，**Then** 消息使用未压缩的完整上下文立即发送；压缩在后台异步执行
2. **Given** 上一次对话触发了后台压缩，**When** 用户发送下一条消息，**Then** 该消息使用压缩后的上下文（最早 30 条已替换为摘要，保留最近 20 条原始消息）
3. **Given** 会话只有 30 条消息，**When** 发送消息时压缩检查触发，**Then** 不发生压缩，消息正常发送
4. **Given** 压缩完成后，**When** 用户继续提问涉及早期对话的内容，**Then** AI 仍能基于摘要回答大致内容

---

### Edge Cases

- 用户发送消息时网络断开：消息应标记为"发送失败"，允许重试
- LLM API 返回错误（密钥无效、速率限制、超时）：显示对应的错误提示而非静默失败
- 用户上传的文件名为中文或包含特殊字符：正确处理文件名存储和显示
- 同一会话并发发送两条消息：第二条消息应在第一条回复完成后才发送
- LLM 未按 artifact 标记格式输出（直接用 \`\`\` 代码块）：前端以普通 markdown 代码块兜底渲染，不生成独立 artifact 卡片
- LLM 返回的 artifact 标记中未指定 lang 属性：默认不应用语法高亮，而非报错
- 压缩在后台执行期间用户连发多条消息：每条消息独立判断是否需要压缩；若上一轮压缩尚未完成，跳过本次压缩
- 首次访问应用时数据库无任何会话：系统自动创建默认会话，用户无感知
- 粘贴大量文本（>10 万字符）到输入框：输入不做截断，但发送前校验提示长度风险
- 项目被删除后，关联的会话 projectId 置 NULL，会话和消息历史仍保留

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 系统 MUST 支持用户输入文本消息并获取 AI 的流式逐 token 回复
- **FR-002**: 系统 MUST 在 AI 回复过程中允许用户中断，并保留已接收的部分内容
- **FR-003**: 系统 MUST 使用 SSE（Server-Sent Events）协议传输 AI 流式回复
- **FR-004**: 系统 MUST 支持用户创建、查看、删除会话；每个会话包含独立的消息历史
- **FR-005**: 系统 MUST 在用户切换会话时加载该会话的完整历史消息
- **FR-006**: 系统 MUST 支持用户创建项目和上传文本文件；上传时校验文件类型和大小（≤1MB）
- **FR-007**: 系统 MUST 将关联项目的文件内容全量注入 system prompt；每个文件截断到 4000 字符，总注入量不超过模型 context window 的 40%；小文件优先保留完整性
- **FR-008**: 系统 MUST 通过 system prompt 引导 LLM 用 `<artifact lang="...">...</artifact>` 标记包裹代码块；StreamHandler 解析标记生成 SSE 事件；前端流式渲染 artifact 卡片；若 LLM 未按标记输出，前端以普通 markdown 代码块兜底渲染
- **FR-009**: 系统 MUST 支持用户在同一会话中自由切换 AI 模型（Claude、OpenAI、DeepSeek）；历史消息以统一格式存储，由各 provider adapter 转换；ContextBuilder 根据当前模型动态调整 system prompt
- **FR-010**: 系统 MUST 在会话消息超过 50 条时触发后台异步压缩：用户当前消息不阻塞，使用完整上下文；压缩在下一次消息时生效；最早 30 条合并为一条摘要，保留最近 20 条
- **FR-011**: 系统 MUST 持久化所有会话和消息到数据库，应用重启后数据不丢失
- **FR-012**: 系统 MUST 对 LLM API 调用失败返回用户可理解的错误信息而非原始错误

### Key Entities

- **Project（项目）**: 用户创建的代码项目容器。包含项目名称、描述、关联的文件列表。一个项目可关联多个会话。
- **ProjectFile（项目文件）**: 上传到项目的代码文件。包含文件名、MIME 类型、文本内容、大小。属于唯一项目。
- **Session（会话）**: 用户与 AI 的一次对话。包含标题、可关联一个项目、按更新时间排序。包含多条消息。
- **Message（消息）**: 对话中的单条消息。包含发送者角色（user/assistant）、Markdown 正文、Artifact 数据、Token 用量、时间戳。
- **Artifact（代码卡片）**: AI 回复中代码块的渲染产物。包含编程语言和代码内容。与消息关联。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 用户从输入消息到看到第一个回复 token 的感知延迟不超过 3 秒（含网络 + LLM 首 token 延迟）
- **SC-002**: 流式回复过程中，token 渲染无可见卡顿（渲染间隔感知 <50ms）
- **SC-003**: 用户可在 1 分钟内完成"创建项目 → 上传文件 → 基于文件提问"的完整链路
- **SC-004**: 会话切换加载完整历史在 1 秒内完成
- **SC-005**: 代码块到 Artifact 卡片的渲染正确率 100%（无遗漏或错位）
- **SC-006**: 50 条消息的会话压缩在不丢失核心主题的前提下完成（压缩后 AI 仍能回答关于早期内容的追问）

## Assumptions

- 目标用户为开发者，具有基本的代码编辑和项目管理能力
- 用户拥有可用的网络连接以访问 LLM API
- 用户自行配置和管理各模型 provider 的 API Key（通过环境变量：`CLAUDE_API_KEY`、`OPENAI_API_KEY`、`DEEPSEEK_API_KEY`）
- v1 为单用户模式，无需用户认证和权限隔离
- 移动端响应式布局为 v2 范围，v1 仅适配桌面端（>=1024px 宽度）
- 跨会话记忆（Memory）系统为 v2 范围，v1 仅做会话内消息持久化和压缩
- 工具执行（shell、文件编辑）、MCP 集成、插件系统均为 v2 范围

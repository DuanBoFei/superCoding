# Data Model: AI Chat Web

**Feature**: 001-ai-chat-web
**Date**: 2026-05-16
**Database**: SQLite (better-sqlite3)

## Entity Relationship Diagram

```
projects 1 ──── * project_files
projects 1 ──── * sessions
sessions 1 ──── * messages
```

## SQL Schema

```sql
-- 项目
CREATE TABLE projects (
  id          TEXT PRIMARY KEY,              -- UUID v4
  name        TEXT NOT NULL,                 -- 项目名称
  description TEXT DEFAULT '',               -- 项目描述
  created_at  TEXT DEFAULT (datetime('now')),
  updated_at  TEXT DEFAULT (datetime('now'))
);

-- 项目文件
CREATE TABLE project_files (
  id          TEXT PRIMARY KEY,              -- UUID v4
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  filename    TEXT NOT NULL,                 -- 原始文件名
  mime_type   TEXT NOT NULL,                 -- text/typescript, text/markdown, ...
  content     TEXT NOT NULL,                 -- 文件文本内容
  size_bytes  INTEGER NOT NULL,              -- 文件大小
  created_at  TEXT DEFAULT (datetime('now'))
);

-- 会话
CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,              -- UUID v4
  title       TEXT DEFAULT 'New Chat',       -- 会话标题
  project_id  TEXT REFERENCES projects(id) ON DELETE SET NULL,
  created_at  TEXT DEFAULT (datetime('now')),
  updated_at  TEXT DEFAULT (datetime('now'))
);

-- 消息
CREATE TABLE messages (
  id          TEXT PRIMARY KEY,              -- UUID v4
  session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content     TEXT NOT NULL,                 -- Markdown 格式
  artifacts   TEXT DEFAULT '[]',             -- JSON: ArtifactData[]
  token_usage TEXT,                          -- NULL for user messages; JSON: {input, output}
  created_at  TEXT DEFAULT (datetime('now'))
);

-- 索引
CREATE INDEX idx_projects_updated ON projects(updated_at DESC);
CREATE INDEX idx_project_files_project ON project_files(project_id);
CREATE INDEX idx_sessions_updated ON sessions(updated_at DESC);
CREATE INDEX idx_sessions_project ON sessions(project_id);
CREATE INDEX idx_messages_session ON messages(session_id, created_at);
```

## Entity Definitions

### Project

```typescript
interface Project {
  id: string;           // UUID
  name: string;         // 项目名称
  description: string;  // 项目描述
  createdAt: string;    // ISO datetime
  updatedAt: string;    // ISO datetime
}
```

### ProjectFile

```typescript
interface ProjectFile {
  id: string;           // UUID
  projectId: string;    // FK → projects.id
  filename: string;     // 原始文件名（含扩展名）
  mimeType: string;     // MIME 类型
  content: string;      // 文件文本内容
  sizeBytes: number;    // 原始文件大小
  createdAt: string;    // ISO datetime
}
```

### Session

```typescript
interface Session {
  id: string;              // UUID
  title: string;           // 会话标题，默认 "New Chat"
  projectId: string | null;// FK → projects.id, nullable
  createdAt: string;       // ISO datetime
  updatedAt: string;       // ISO datetime
}
```

### Message

```typescript
type MessageRole = 'user' | 'assistant';

interface Message {
  id: string;              // UUID
  sessionId: string;       // FK → sessions.id
  role: MessageRole;
  content: string;         // Markdown 格式正文
  artifacts: ArtifactData[];// 解析后的 artifact 数据
  tokenUsage: TokenUsage | null; // null for user messages
  createdAt: string;       // ISO datetime
}

interface ArtifactData {
  lang: string;            // typescript | python | go | ...
  content: string;         // 代码内容
}

interface TokenUsage {
  input: number;
  output: number;
}
```

## Data Constraints

| 约束 | 规则 |
|------|------|
| ID 生成 | UUID v4，应用层生成，不依赖 DB 自增 |
| 级联删除 | 删除 Project → 级联删除 ProjectFile；删除 Session → 级联删除 Message |
| Project 删除时 Session 行为 | `ON DELETE SET NULL`，会话保留但解除项目关联 |
| 消息内容 | 非空字符串 |
| 文件大小 | 最大 1MB (1,048,576 bytes) |
| artifacts JSON | 默认值 `'[]'`，非空时为 `[{lang, content}, ...]` |
| token_usage JSON | `null` 或 `{"input": N, "output": N}` |

## Data Access Patterns

| 模式 | SQL | 调用频率 |
|------|-----|---------|
| 获取会话列表 | `SELECT * FROM sessions ORDER BY updated_at DESC` | 低频（页面加载、切换会话） |
| 获取会话消息 | `SELECT * FROM messages WHERE session_id=? ORDER BY created_at` | 中频（切换会话） |
| 插入用户消息 | `INSERT INTO messages ...` | 高频（每次发送） |
| 插入 AI 消息 | `INSERT INTO messages ...` | 高频（每次回复完成） |
| 获取项目文件 | `SELECT * FROM project_files WHERE project_id=?` | 中频（聊天开始时） |
| 压缩操作 | `DELETE FROM messages WHERE id IN (...)` + `INSERT INTO messages ...` | 低频（超过 50 条时触发） |
| 消息计数 | `SELECT COUNT(*) FROM messages WHERE session_id=?` | 低频（压缩检查） |

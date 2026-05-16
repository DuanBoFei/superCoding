# API Contracts: AI Chat Web

**Feature**: 001-ai-chat-web
**Generated**: 2026-05-16

---

## REST Endpoints

### GET /api/sessions

获取所有会话列表，按更新时间降序。

```
Response 200:
{
  "data": [
    {
      "id": "uuid",
      "title": "Session title",
      "projectId": "uuid | null",
      "createdAt": "2026-05-16T10:00:00.000Z",
      "updatedAt": "2026-05-16T14:30:00.000Z"
    }
  ]
}
```

### POST /api/sessions

创建新会话。

```
Request:
{
  "projectId": "uuid | undefined"
}

Response 201:
{
  "data": {
    "id": "uuid",
    "title": "New Chat",
    "projectId": "uuid | null",
    "createdAt": "2026-05-16T14:30:00.000Z",
    "updatedAt": "2026-05-16T14:30:00.000Z"
  }
}

Error 400: { "error": "projectId does not exist" }
```

### GET /api/sessions/:id

获取会话详情，含完整消息历史。

```
Response 200:
{
  "data": {
    "session": { ... },
    "messages": [
      {
        "id": "uuid",
        "sessionId": "uuid",
        "role": "user | assistant",
        "content": "markdown text",
        "artifacts": [{"lang": "typescript", "content": "const x = 1;"}],
        "tokenUsage": {"input": 100, "output": 50} | null,
        "createdAt": "2026-05-16T14:30:01.000Z"
      }
    ]
  }
}

Error 404: { "error": "Session not found" }
```

### DELETE /api/sessions/:id

删除会话及关联消息。

```
Response 204: (no body)
Error 404: { "error": "Session not found" }
```

### GET /api/projects

获取所有项目。

```
Response 200:
{
  "data": [
    {
      "id": "uuid",
      "name": "my-project",
      "description": "...",
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

### POST /api/projects

创建新项目。

```
Request:
{
  "name": "string (required, non-empty)",
  "description": "string (optional)"
}

Response 201:
{
  "data": {
    "id": "uuid",
    "name": "my-project",
    "description": "...",
    "createdAt": "...",
    "updatedAt": "..."
  }
}

Error 400: { "error": "Project name is required" }
```

### GET /api/projects/:id

获取项目详情，含文件列表。

```
Response 200:
{
  "data": {
    "project": { ... },
    "files": [
      {
        "id": "uuid",
        "projectId": "uuid",
        "filename": "example.ts",
        "mimeType": "text/typescript",
        "content": "// file content",
        "sizeBytes": 1024,
        "createdAt": "..."
      }
    ]
  }
}

Error 404: { "error": "Project not found" }
```

### POST /api/projects/:id/files

上传文件到项目。

```
Request: multipart/form-data
  field: "file" (single file)

Response 201:
{
  "data": {
    "id": "uuid",
    "projectId": "uuid",
    "filename": "example.ts",
    "mimeType": "text/typescript",
    "content": "// file content",
    "sizeBytes": 1024,
    "createdAt": "..."
  }
}

Error 400: { "error": "Empty file" }
Error 404: { "error": "Project not found" }
Error 413: { "error": "File too large. Max 1MB" }
Error 422: { "error": "Unsupported file type: .exe" }
```

### DELETE /api/projects/:id/files/:fid

删除项目中的文件。

```
Response 204: (no body)
Error 404: { "error": "File not found" }
```

### GET /api/models

获取可用模型列表。模型列表由服务端配置决定。

```
Response 200:
{
  "data": [
    { "id": "claude-sonnet-4-6", "name": "Claude Sonnet 4.6", "provider": "anthropic" },
    { "id": "claude-opus-4-7", "name": "Claude Opus 4.7", "provider": "anthropic" },
    { "id": "gpt-4o", "name": "GPT-4o", "provider": "openai" },
    { "id": "deepseek-v3", "name": "DeepSeek V3", "provider": "deepseek" }
  ]
}
```

---

## SSE Stream Contract

### POST /api/chat/:sessionId

```
Request:
  Content-Type: application/json
  Body:
  {
    "text": "string (required, non-empty)",
    "model": "string (required, e.g. 'claude-sonnet-4-6')",
    "projectId": "string | undefined"
  }

Response:
  Content-Type: text/event-stream
  Cache-Control: no-cache
  Connection: keep-alive
```

### SSE Event Format

每个事件格式：`event: <name>\ndata: <json>\n\n`

| Event | Payload | Value Example |
|-------|---------|---------------|
| `text_delta` | `{ "content": "str" }` | `{"content": "你好，"}` |
| `artifact_start` | `{ "lang": "str", "position": int }` | `{"lang": "typescript", "position": 0}` |
| `text_delta` | `{ "content": "str" }` | (artifact 内代码 token) |
| `artifact_end` | `{ "lang": "str", "position": int }` | `{"lang": "typescript", "position": 0}` |
| `done` | `{ "usage": {"input": int, "output": int} }` | `{"usage": {"input": 1500, "output": 350}}` |
| `error` | `{ "message": "str" }` | `{"message": "API rate limit exceeded"}` |

### Error Codes for SSE

| HTTP Status | SSE Event | Condition |
|-------------|-----------|-----------|
| 404 | — | Session not found |
| 400 | — | text or model is empty |
| 200 | `error` event | LLM API error during streaming |
| 200 | Normal flow | Connection timeout (120s idle) |

### Stream Lifecycle

```
1. POST /api/chat/:sessionId
2. Server: validates, saves user message, starts AgentEngine
3. Server: sends 200 with text/event-stream headers
4. Server: streams text_delta events as tokens arrive
5. Server: streams artifact_start/text_delta/artifact_end for code blocks
6. Server: streams done event with token usage
7. Server: closes connection
   Client abort at any time → Server stops streaming, keeps partial content
```

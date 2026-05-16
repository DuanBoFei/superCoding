---
name: "speckit-taskstoissues"
description: "将 tasks 转为 GitHub Issues（仅当 remote 为 GitHub 且具备创建 Issue 的能力时）。"
compatibility: "需要已初始化的 Spec Kit 目录结构（含 `.specify/`）"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/taskstoissues.md"
---


## 用户输入

```text
$ARGUMENTS
```

若非空，**必须**先理解用户输入。

## 扩展钩子

- `hooks.before_taskstoissues` / `hooks.after_taskstoissues`（规则同官方）。

## 概要

1. 在仓库根运行 `check-prerequisites.sh --json --require-tasks --include-tasks`（Windows 用 powershell 版），解析 `FEATURE_DIR` 与 tasks 路径。

2. 执行 `git config --get remote.origin.url` 取得远程地址。

> [!CAUTION]
> **仅当** remote 为 **GitHub** URL 时才允许继续；否则用**中文**说明原因并停止。

3. 对每个任务，通过 **GitHub MCP**（或用户环境提供的等价能力）在 **与 remote 完全一致的仓库** 中创建 Issue。

> [!CAUTION]
> **绝不**在与 `remote.origin.url` 不匹配的仓库中创建 Issue。

4. 全程说明用**中文**；涉及仓库名、Issue 链接可保留英文原文。

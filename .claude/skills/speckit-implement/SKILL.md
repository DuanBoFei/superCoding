---
name: "speckit-implement"
description: "根据 tasks.md 中的任务列表执行实现阶段（读任务、改代码、跑检查）。"
compatibility: "需要已初始化的 Spec Kit 目录结构（含 `.specify/`）"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/implement.md"
---


## 用户输入

```text
$ARGUMENTS
```

若非空，**必须**先理解用户输入。

## 扩展钩子

- `hooks.before_implement` / `hooks.after_implement`（规则同官方英文版）。

## 概要

1. 在仓库根运行 `check-prerequisites.sh --json --require-tasks --include-tasks`（Windows 用 `powershell` 下同名脚本），解析 `FEATURE_DIR`、`AVAILABLE_DOCS`；路径绝对化。

2. **检查清单目录**（若存在 `FEATURE_DIR/checklists/`）：统计各文件中 `- [ ]` / `- [x]` / `- [X]`；若有未完成项，用**中文**展示表格并询问是否仍要继续；用户拒绝则停止。

3. **加载上下文**：必读 `tasks.md`、`plan.md`；按需读 `spec.md`、`data-model.md`、`contracts/`、`research.md` 等。

4. **执行任务**：按 `tasks.md` 顺序实现；每步遵守宪章与计划中的架构约定；完成后更新任务勾选状态（与英文版勾选约定一致）。

5. 用**中文**汇报进度、阻塞与后续建议。

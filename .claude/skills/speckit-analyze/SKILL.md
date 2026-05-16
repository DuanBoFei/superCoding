---
name: "speckit-analyze"
description: "在生成 tasks 之后，对 spec / plan / tasks 做只读的交叉一致性与质量分析。"
compatibility: "需要已初始化的 Spec Kit 目录结构（含 `.specify/`）"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/analyze.md"
---


## 用户输入

```text
$ARGUMENTS
```

若非空，**必须**先理解用户输入。

## 扩展钩子

- `hooks.before_analyze` / `hooks.after_analyze`（规则同官方）。

## 目标

在实现前发现三份核心产物（`spec.md`、`plan.md`、`tasks.md`）之间的不一致、重复、歧义与欠规范之处。**本命令严禁修改任何文件**；只输出结构化分析报告，可选给出修复建议（须由用户明确同意后再由其他流程修改）。

## 宪章优先

`.specify/memory/constitution.md` 为**硬约束**：若与宪章冲突，标记为 **CRITICAL**，应调整 spec/plan/tasks，而非弱化或忽略原则。若要改原则，须走单独的宪章更新流程。

## 执行步骤（摘要）

1. 运行 `check-prerequisites.sh --json --require-tasks --include-tasks`，解析得 `FEATURE_DIR`，推导绝对路径 `SPEC`/`PLAN`/`TASKS`。缺失则报错并提示先运行前置命令。

2. **渐进加载**：分别从三份文档读取必要章节（用户故事、技术上下文、任务阶段、依赖等），避免一次性全文塞满上下文。

3. **分析维度**：一致性（术语、编号、路径）、覆盖度（每个故事是否有任务）、风险（安全/性能/数据）、宪章门禁对齐等。

4. 输出：**中文**撰写报告，含严重级别（CRITICAL/MAJOR/MINOR）、证据摘录、建议动作列表。

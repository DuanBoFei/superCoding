---
name: "speckit-plan"
description: "使用计划模板执行实现规划流程，生成设计类产物（plan、research、contracts 等）。"
compatibility: "需要已初始化的 Spec Kit 目录结构（含 `.specify/`）"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/plan.md"
---


## 用户输入

```text
$ARGUMENTS
```

若非空，**必须**先理解用户补充说明再继续。

## 执行前：扩展钩子

若存在 `.specify/extensions.yml`，读取 `hooks.before_plan`；规则与官方英文版技能相同（`enabled`、`condition` 不求值、可选/必选钩子的输出格式等）。无效 YAML 静默跳过。执行完成后同样检查 `hooks.after_plan`。

## 概要流程

1. **环境准备**：在仓库根目录运行 `setup-plan` 脚本并解析 JSON：
   - **macOS/Linux**：`.specify/scripts/bash/setup-plan.sh --json`
   - **Windows**：`.specify/scripts/powershell/setup-plan.ps1`（参数与 bash 版一致）
   - 从 JSON 读取 `FEATURE_SPEC`、`IMPL_PLAN`、`SPECS_DIR`、`BRANCH` 等字段。  
   - 若参数含单引号（如 `I'm Groot`），按 Shell 转义规则传递。

2. **加载上下文**：读取功能规格 `FEATURE_SPEC`、宪章 `.specify/memory/constitution.md`，以及已展开的 `IMPL_PLAN` 模板。

3. **执行计划工作流**（按 `IMPL_PLAN` 模板结构填充）：
   - 填写 Technical Context（未知项标为 `NEEDS CLARIFICATION`）
   - 根据宪章填写 Constitution Check；若门禁失败且无正当理由 → **ERROR**
   - Phase 0：生成 `research.md`，消除所有 NEEDS CLARIFICATION
   - Phase 1：生成 `data-model.md`、`contracts/`、`quickstart.md`
   - Phase 1：运行模板要求的 agent 脚本更新上下文
   - 设计完成后再次评估 Constitution Check

4. **结束与汇报**：本命令在 Phase 2 规划阶段结束后停止；向用户汇报分支、`IMPL_PLAN` 路径及生成物列表。

5. **路径约定**：文件系统操作用**绝对路径**；写入文档与 agent 上下文时用相对仓库的路径。

## 阶段说明（与上游一致）

### Phase 0：提纲与研究

- 从 Technical Context 提取未知项 → 研究任务；依赖与集成 → 最佳实践任务。
- 将结论汇总到 `research.md`（决策 / 理由 / 备选方案）。

### Phase 1：设计与契约

- 先决：`research.md` 已完成。
- 从规格抽取实体 → `data-model.md`。
- 如有对外接口 → 在 `contracts/` 下记录契约。
- 更新 `.cursor/rules/specify-rules.mdc` 中 `<!-- SPECKIT START -->` 与 `<!-- SPECKIT END -->` 之间的计划引用，指向本流程生成的 plan 文件。

## 关键规则

- 门禁失败或未解决的澄清项 → **ERROR**。
- 钩子输出格式必须与英文模板一致，便于工具链解析。

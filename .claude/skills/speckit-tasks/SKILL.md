---
name: "speckit-tasks"
description: "基于已有设计产物，生成带依赖顺序的可执行 tasks.md。"
compatibility: "需要已初始化的 Spec Kit 目录结构（含 `.specify/`）"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/tasks.md"
---


## 用户输入

```text
$ARGUMENTS
```

若非空，**必须**先理解用户输入。

## 扩展钩子

- 执行前：`hooks.before_tasks`
- 执行后：`hooks.after_tasks`  
规则与官方英文版相同。

## 概要

1. **准备**：在仓库根运行（按平台选择脚本目录 **bash** 或 **powershell**）  
   `check-prerequisites.sh --json`（Windows 为同名 `.ps1`），解析 JSON 得到 `FEATURE_DIR`、`AVAILABLE_DOCS` 等；路径用绝对路径。注意 Shell 引号转义。

2. **读取设计文档**（在 `FEATURE_DIR` 下）：
   - **必需**：`plan.md`、`spec.md`
   - **可选**：`data-model.md`、`contracts/`、`research.md`、`quickstart.md`  
   按实际存在情况生成任务；缺失则不强求。

3. **生成逻辑**：
   - 从 `plan.md` 提取技术栈、库、目录结构
   - 从 `spec.md` 提取用户故事及优先级（P1/P2…）
   - 若存在数据模型与契约，映射到对应故事
   - 按故事组织阶段、依赖与可并行任务；校验每个故事可独立验证

4. **输出**：以 `.specify/templates/tasks-template.md` 为结构生成 `tasks.md`，包含：初始化 → 基础（跨故事阻塞）→ 各故事阶段（按优先级）→ 收尾/横切关注点。任务格式须符合上游「清单格式」规则。

5. 用**中文**简述任务分组思路；任务正文中的文件路径、命令可与英文版保持一致以便脚本消费。

---
name: "speckit-specify"
description: "从自然语言功能描述创建或更新功能规格（spec），并写入 specs 目录与质量检查清单。"
compatibility: "需要已初始化的 Spec Kit 目录结构（含 `.specify/`）"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/specify.md"
---


## 用户输入

```text
$ARGUMENTS
```

触发消息里用户在命令后的文字 **就是** 功能描述。除非为空，否则不要请用户重复。若 `$ARGUMENTS` 在文中字面出现，仍以上下文真实描述为准。

## 执行前：扩展钩子

读取 `.specify/extensions.yml` 的 `hooks.before_specify`（规则同官方：YAML 无效则跳过、`enabled: false` 跳过、不解析 `condition`、按 `optional` 输出规定格式的 Extension Hooks 块）。

## 概要

### 1. 功能短名

- 从描述提取 2–4 个词作目录短名，可用「动词-名词」；保留技术缩写（OAuth2、API 等）。

### 2. 分支（可选）

若 `before_specify` 钩子已创建分支并输出含 `BRANCH_NAME` / `FEATURE_NUM` 的 JSON，记录下来；**规格目录名不必与分支名相同**。若用户显式提供 `GIT_BRANCH_NAME`，原样交给钩子。

### 3. 创建规格目录

- 默认在 `specs/` 下（除非用户显式指定 `SPECIFY_FEATURE_DIRECTORY`）。
- 解析顺序：用户指定目录 → 否则读 `.specify/init-options.json` 的 `branch_numbering`：`timestamp` 用时间戳前缀；`sequential` 或缺省用三位递增号扫描 `specs/`。
- 目录名：`<前缀>-<短名>`。执行 `mkdir -p`，将 `.specify/templates/spec-template.md` 复制为 `SPECIFY_FEATURE_DIRECTORY/spec.md`。
- 将解析到的目录写入 `.specify/feature.json`：`{"feature_directory": "<实际路径>"}`（写真实路径字符串）。

**重要**：每次 `/speckit.specify` 只创建一个功能；目录与文件由本命令创建，不由钩子创建。

### 4. 填写规格

按模板章节顺序，基于用户描述生成内容：

- 无描述 → **ERROR**：`No feature description provided`
- 合理推断缺口；仅在影响范围/体验且存在多解且无默认时，使用 `[NEEDS CLARIFICATION: 具体问题]`，**全文最多 3 处**。
- 填写用户场景与测试；若无清晰用户流 → **ERROR**：`Cannot determine user scenarios`
- 功能需求须可测试；成功标准须可度量且**不绑定**具体技术栈。

### 5. 质量校验与清单

写初稿后，在 `SPECIFY_FEATURE_DIRECTORY/checklists/requirements.md` 生成检查清单（结构见英文原版示例块）：逐项自检；未通过则修订 spec（最多 3 轮迭代）；仍有 `[NEEDS CLARIFICATION]` 时按英文版表格格式向用户提问（最多 3 题），收集答案后写回 spec。

Markdown 表格须对齐管道符、表头分隔线至少三个 `-`。

### 6. 汇报

用**中文**汇报：`SPECIFY_FEATURE_DIRECTORY`、`SPEC_FILE`、清单结果、是否可进入 `/speckit.clarify` 或 `/speckit.plan`。

## 执行后：扩展钩子

检查 `hooks.after_specify`，规则同前。

## 写作原则

- 写 **WHAT / WHY**，避免 **HOW**（不写具体框架、API、代码结构）。
- 面向业务读者；不要内嵌本命令生成的检查清单以外的嵌入式清单。

## 成功标准示例（好的 / 坏的）

- 好：「用户可在 3 分钟内完成结账」
- 坏：「API 延迟 <200ms」（过技术）；改为用户可感知的表述。

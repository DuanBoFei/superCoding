---
name: "speckit-constitution"
description: "根据交互或用户提供的原则，创建或更新项目宪章，并同步依赖模板。"
compatibility: "需要已初始化的 Spec Kit 目录结构（含 `.specify/`）"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/constitution.md"
---


## 用户输入

```text
$ARGUMENTS
```

若非空，**必须**先理解用户输入。

## 执行前 / 执行后：扩展钩子

- 执行前：`.specify/extensions.yml` 中 `hooks.before_constitution`
- 执行后：`hooks.after_constitution`  
规则与官方英文版相同（`enabled`、`condition`、可选/必选钩子输出格式）。

## 概要

你在维护 **`.specify/memory/constitution.md`**。该文件来自模板，含 `[占位符]`。你的任务是：(a) 收集/推导具体值；(b) 精确替换占位符；(c) 将变更传播到依赖模板。

若宪章文件缺失，先从 `.specify/templates/constitution-template.md` 复制。

### 执行步骤

1. 读取现有宪章，列出所有 `[大写下划线占位符]`。若用户指定原则条数与模板不同，按用户数量重组结构。

2. 为占位符赋值：优先对话中的显式输入；否则从 README、文档、历史版本推断。日期：`RATIFICATION_DATE` 为首次采纳日；`LAST_AMENDED_DATE` 若有实质修改则为今日。`CONSTITUTION_VERSION` 按语义化版本规则递增（MAJOR/MINOR/PATCH 含义与英文版一致）。

3. 生成更新后的正文：去掉无解释的括号占位符；保持标题层级；每条原则需可检验、少模糊词（将含糊的 “should” 改为 MUST/SHOULD 并说明理由）。

4. **一致性检查**：阅读 `plan-template.md`、`spec-template.md`、`tasks-template.md` 等，确保 Constitution Check 与原则一致；更新仍引用旧原则的段落。

5. 在宪章文件**顶部**以 HTML 注释形式写入《同步影响报告》：版本变化、修改的原则、增删章节、各模板更新状态（✅/⚠）、推迟的 TODO。

6. 校验：无莫名残留占位符；版本行与报告一致；日期 `YYYY-MM-DD`；原则可测试。

7. 写回 `.specify/memory/constitution.md`（覆盖）。

8. 用**中文**向用户总结：新版本与 bump 理由、需人工跟进项、建议的 commit message。

## 样式

- 保持模板标题级别；节与节之间单个空行。

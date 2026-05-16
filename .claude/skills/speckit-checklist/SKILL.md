---
name: "speckit-checklist"
description: "为当前功能生成「需求写作质量」检查清单（验证需求是否写清楚，而非测代码）。"
compatibility: "需要已初始化的 Spec Kit 目录结构（含 `.specify/`）"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/checklist.md"
---


## 核心理念（中文）

检查清单是**需求文档的单元测试**：验证需求是否完整、清晰、可度量、无歧义——**不是**验证按钮是否可点、接口是否返回 200。

- ❌ 不要写「验证错误处理是否工作」这类实现测试项  
- ✅ 要写「是否所有卡片类型都定义了视觉层级要求」这类**需求质量**项

## 用户输入

```text
$ARGUMENTS
```

若非空，**必须**先理解用户输入。

## 扩展钩子

- `hooks.before_checklist` / `hooks.after_checklist`（规则同官方）。

## 执行步骤（摘要）

1. 运行 `check-prerequisites.sh --json` 解析 `FEATURE_DIR` 与可用文档列表；路径绝对化。

2. **澄清意图**：结合 `$ARGUMENTS` 与 spec/plan/tasks 中的信号，最多生成 **3** 个会实质影响清单内容的追问（若已明确则跳过）；用**中文**提问。

3. 根据用户关注的领域（安全、性能、无障碍、发布门禁等）动态生成检查项；输出为 Markdown 清单文件（路径与命名约定与英文版一致，通常写在功能目录的 `checklists/` 下）。

4. 项应可勾选、可独立判断真伪；避免泛泛的「检查代码质量」。

5. 用**中文**说明清单用途、如何与 `/speckit.plan` 等步骤衔接。

---
name: "speckit-clarify"
description: "在规划前，通过最多 5 个高信号问题澄清规格歧义，并把答案写回 spec。"
compatibility: "需要已初始化的 Spec Kit 目录结构（含 `.specify/`）"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/clarify.md"
---


## 用户输入

```text
$ARGUMENTS
```

若非空，**必须**先理解用户输入。

## 扩展钩子

- `hooks.before_clarify` / `hooks.after_clarify`（规则同官方）。

## 目标

在调用 `/speckit.plan` **之前** 降低规格歧义。若用户声明跳过澄清（如探索性 spike），可继续但须用**中文**警告返工风险。

## 执行步骤（摘要）

1. 在仓库根运行 `check-prerequisites.sh --json --paths-only`（Windows 用 powershell 版），解析 `FEATURE_DIR`、`FEATURE_SPEC` 等；失败则提示重新运行 `speckit-specify` 或检查环境。

2. 读取当前 `spec.md`，按上游分类法（功能范围、数据模型、交互与 UX、边界情况等）做覆盖扫描，标记 Clear / Partial / Missing。

3. 选出最多 **5** 个最关键问题；用**中文**展示选项表（若适用），等待用户选择后把结论写回 spec（替换或删除歧义段落）。

4. 禁止在此阶段修改 `plan.md` / `tasks.md`。

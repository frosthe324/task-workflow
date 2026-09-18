# Agent 工作流模板

基于任务的 agent 编码工作流的项目脚手架。将这些文件复制到项目的 `.agent/` 目录以采纳该工作流。

## 文件

| 文件 | 用途 |
|---|---|
| `AGENTS.md` | 项目知识地图 — 目录布局、开始前检查清单、任务启动步骤、skills 表。Agent 进项目时读。 |
| `kanban.md` | 项目看板 — Backlog + WIP + Completed（近期 5 条）。人和 agent 共同维护。 |
| `completed-index.md` | 已完成任务历史骨架 — 放在 `.agent/tasks/completed/index.md`。归档任务全量记录。 |
| `plan.md` | 任务计划骨架 — 目标、改动清单、验证方式、按轮次执行记录。 |
| `journal.md` | 任务日志骨架 — 原始观测、失败、弯路，以及"待验/待决"清单（收尾时与 handoff 对账）。 |
| `handoff.md` | 8 节交接信骨架 — 由 `handoff` skill 在会话中断时产出。 |
| `MEMORY.md` | 记忆库索引骨架 — 判据索引含维护规则块（体检触发、准入门槛、上次体检记录）。 |
| `PROMPT.md` | 供 cc-switch 分发的提示词文本（opencode 全局提示词、pi slash command 源）。 |
| `README.md` | 本文件 — manifest 与使用指南。 |

## 用法

```bash
# 在新项目中采纳
cp -r ~/.agents/agent-workflow/templates/* .agent/

# 编辑 AGENTS.md — 填入项目名，添加项目特定约定
# 初始化看板 — kanban.md 已复制；添加 backlog 条目
# 初始化记忆库
# （MEMORY.md 已复制；随 case 写入逐步添加主题）
# 初始化已完成索引
mkdir -p .agent/tasks/completed
cp ~/.agents/agent-workflow/templates/completed-index.md .agent/tasks/completed/index.md

# 启动任务
mkdir -p .agent/tasks/{jira-id title}/
cp ~/.agents/agent-workflow/templates/plan.md .agent/tasks/{jira-id title}/
cp ~/.agents/agent-workflow/templates/journal.md .agent/tasks/{jira-id title}/
```

## 与 skills 的关系

四个 skill 管理工作流行为。它们在 `~/.agents/agent-workflow/skills/`，不在这里。

| Skill | 职责 |
|---|---|
| `wrap-up` | 任务完成：读 journal、分流到 memory + profile、归档、更新看板 + 索引。 |
| `handoff` | 会话中断：定基线 + 读 journal + 写 handoff.md。 |
| `memory-curation` | 记忆库专员：case 格式、准入门槛、查重、体检。 |
| `user-profile` | 全局用户画像维护（`~/.agents/user-profile.md`）。 |

模板定义**结构**；skill 定义**行为**。模板是静态骨架 — 复制后自定义。Skill 按触发加载 — 不要复制进项目。

## 分发

- 模板是静态文件，通过 `cp -r` 手动管理。
- Skill 通过 cc-switch 管理（按 agent UI 开关）。
- 供 cc-switch 分发的提示词文本在 `PROMPT.md`（本目录）。
- pi slash command：`~/.pi/agent/prompts/workflow.md` 是 `PROMPT.md` 的 pi slash command 版本。在 pi 中用 `/workflow` 调用。

## Changelog

| 日期 | 改动 |
|---|---|
| 2026-09-08 | 初始创建：5 份骨架 (AGENTS/plan/journal/handoff/MEMORY) + README + PROMPT |
| 2026-09-15 | 瘦身 AGENTS.md 模板。添加 pi slash command (`workflow.md`)。添加 PROMPT.md。 |
| 2026-09-15 | 改名为"基于任务的 agent 编码工作流"。从 `wrap-up` 拆分 `handoff` skill。 |
| 2026-09-15 | 添加看板 (`kanban.md`) + 已完成索引 (`completed-index.md`)。添加 wrap-up 第 7 步。所有文件迁移到 `~/.agents/agent-workflow/`。 |

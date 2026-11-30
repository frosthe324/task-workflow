# 项目看板

> 人与 AI agent 共同维护。配置了外部项目/任务系统（Jira / 飞书 / Linear 等）时优先读外部数据源；本看板作为自动本地 fallback 与状态镜像。
> Agent：启动任务时自动添加/移入 `WIP`，Wrap-up/Submit 时 `WIP -> In Review`（附 Draft MR 链接），MR 合并或本地直接结项后移入 `Completed`。
> Completed 段保留最近 5 条；完整历史见 `.agent/tasks/completed/index.md`。

## Backlog
- [ ] {task-id} {title}

## WIP
- [ ] {task-id} {title} — `.agent/tasks/{task-id title}/`

## In Review
- [ ] {task-id} {title} — MR: {url}

## Completed (近期 5 条)
- [x] {task-id} {title} — {yyyy-MM-dd}
<!-- 完整历史：.agent/tasks/completed/index.md -->

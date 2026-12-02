# 项目看板

> 人与 AI agent 共同维护。配置了外部跟踪系统（Jira / 飞书 / Linear 等）时以其优先；本看板是自动的本地回退与镜像。
> Agent：启动任务时自动添加/移入 `WIP`；Wrap-up/Submit 时 `WIP -> In Review`（附 Draft MR 链接）；MR 合并后（或本地直接结项时）`In Review -> Completed`。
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

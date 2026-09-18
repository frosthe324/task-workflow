# 项目看板

> 人和 AI agent 共同维护。
> Agent：任务启动时读，任务启动时更新（Backlog → WIP），收尾时更新（WIP → Completed）。
> Completed 段保留最近 5 条；完整历史在 .agent/tasks/completed/index.md

## Backlog
- [ ] {jira-id} {title}

## WIP
- [ ] {jira-id} {title} — `.agent/tasks/{jira-id title}/`

## Completed (近期 5 条)
- [x] {jira-id} {title} — {yyyy-MM-dd}
<!-- 完整历史：.agent/tasks/completed/index.md -->

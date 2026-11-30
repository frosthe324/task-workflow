# 项目看板

> 人和 AI agent 共同维护。任务默认由人类创建；agent 只在获得人类显式授权时添加 backlog 条目，并记入该任务 journal 的 `## Decisions`。
> Agent：任务启动时 Backlog -> WIP，Submit 时 WIP -> In Review，收尾时 In Review -> Completed。
> Completed 段保留最近 5 条；完整历史在 .agent/tasks/completed/index.md

## Backlog
- [ ] {jira-id} {title}

## WIP
- [ ] {jira-id} {title} — `.agent/tasks/{jira-id title}/`

## In Review
- [ ] {jira-id} {title} — MR: {url}

## Completed (近期 5 条)
- [x] {jira-id} {title} — {yyyy-MM-dd}
<!-- 完整历史：.agent/tasks/completed/index.md -->

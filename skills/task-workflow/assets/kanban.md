# Project Kanban

> Co-maintained by human and AI agent. External trackers (Jira / Feishu / Linear / etc.)
> take priority when configured; this board is the automatic local fallback and mirror.
> Agent: starting a task adds/moves it to `WIP` automatically; `WIP -> In Review` at
> Wrap-up/Submit (with Draft MR URL); `In Review -> Completed` once merged (or directly
> on local closeout).
> Completed keeps the last 5; full history in `.agent/tasks/completed/index.md`.

## Backlog
- [ ] {task-id} {title}

## WIP
- [ ] {task-id} {title} — `.agent/tasks/{task-id title}/`

## In Review
- [ ] {task-id} {title} — MR: {url}

## Completed (recent 5)
- [x] {task-id} {title} — {yyyy-MM-dd}
<!-- Full history: .agent/tasks/completed/index.md -->

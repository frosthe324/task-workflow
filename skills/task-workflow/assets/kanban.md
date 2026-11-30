# Project Kanban

> Co-maintained by human and AI agent. The human creates tasks by default; an agent
> adds a backlog entry only with explicit human authorization, recorded in that task's
> journal `## Decisions`.
> Agent: Backlog -> WIP at task start, WIP -> In Review at Submit, In Review -> Completed at wrap-up.
> Completed keeps the last 5; full history in .agent/tasks/completed/index.md

## Backlog
- [ ] {jira-id} {title}

## WIP
- [ ] {jira-id} {title} — `.agent/tasks/{jira-id title}/`

## In Review
- [ ] {jira-id} {title} — MR: {url}

## Completed (recent 5)
- [x] {jira-id} {title} — {yyyy-MM-dd}
<!-- Full history: .agent/tasks/completed/index.md -->

# {Project Name} Agent Workflow

This project uses the task-based agent coding workflow. Behavioral rules and skill usage live in the global prompt or `/workflow` slash command. Operational rules live in each skill's SKILL.md. This file declares project-specific structure and conventions.

## Directory structure

```
.agent/
├── kanban.md               # project kanban (Backlog + WIP + Completed)
├── tasks/                  # in-progress tasks
│   ├── {jira-id title}/    # or {yyyy-mm-dd title} (no Jira)
│   │   ├── plan.md
│   │   ├── journal.md
│   │   └── handoff.md
│   └── completed/          # archived tasks
│       └── index.md        # full completed-task history
└── memory/                 # project memory store
    ├── MEMORY.md           # judgment index (retrieval entry point)
    └── {yyyy-MM-dd} {entry}.md  # case files
```

## Read before starting

1. `~/.agents/user-profile.md` - global user profile
2. `.agent/kanban.md` - project kanban board (current work status)
3. `.agent/memory/MEMORY.md` - project judgment index
4. This file

## Task start

1. Read `.agent/kanban.md` — check Backlog and WIP
2. If task is in Backlog → move to WIP section
   If task is new (not in kanban) → add entry to WIP section
3. `mkdir -p .agent/tasks/{jira-id title}/`
4. Copy `plan.md` and `journal.md` from `~/.agents/agent-workflow/templates/`
5. Write `plan.md`: goal, plan, verification approach

## Skills

| Skill | Role |
|---|---|
| `wrap-up` | Task completion: journal → triage → memory + profile → archive → kanban update |
| `handoff` | Session interruption: baseline + read journal + write handoff.md |
| `memory-curation` | Case format, admission, dedup, health checks |
| `user-profile` | Global user profile maintenance |

Load on trigger via the host agent's skill mechanism. Full rules in each SKILL.md.

---

<!-- Project customization: add project-specific conventions, environment notes, hard constraints below -->

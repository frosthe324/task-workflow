# {Project Name} Agent Workflow

This project uses the task-based agent coding workflow, delivered as the
`task-workflow` skill. That skill is the entry point and owns the phase rules. This
file declares project-specific structure and conventions.

## Directory structure

```
.agent/
├── kanban.md               # the board (Backlog + WIP + In Review + Completed)
├── tasks/                  # in-progress tasks
│   ├── {jira-id title}/    # or {yyyy-MM-dd title} when there is no Jira
│   │   ├── plan.md
│   │   ├── journal.md
│   │   └── review.md
│   └── completed/          # archived tasks
│       └── index.md        # full completed-task history
└── memory/                 # project memory store
    ├── MEMORY.md           # judgment index (retrieval entry point)
    └── {yyyy-MM-dd} {entry}.md  # case files
```

## Read before starting

1. `~/.agents/user-profile.md` - global user profile
2. `.agent/kanban.md` - the board (current work status)
3. `.agent/memory/MEMORY.md` - project judgments
4. This file

## Task start

Tasks are created by the human on the board.

1. Read `.agent/kanban.md`; take the chosen task and move it Backlog -> WIP.
   If it is not on the board, ask the human to add it - do not add it yourself.
2. Create `.agent/tasks/{task}/` and copy the `plan.md` and `journal.md` templates
   from the skill's `assets/`.
3. Enter the `task-workflow` skill at the **Plan** phase.

## Skills

| Skill | Role |
|---|---|
| `task-workflow` | The whole tracked lifecycle: Plan -> Execute -> Verify -> Submit -> Wrap-up. Memory maintenance, the user profile, and handoff notes are references inside it. |

Load on trigger via the host agent's skill mechanism. Full rules in the skill.

---

<!-- Project customization: add project-specific conventions, environment notes, hard constraints below -->
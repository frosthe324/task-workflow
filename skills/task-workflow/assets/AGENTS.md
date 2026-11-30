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

1. This file - project structure, the declared user profile, and overrides.
2. The user profile at the path declared here (`<fill in per project>`, relative to
   the repository root or `~` per the host). No declaration, or the placeholder still
   unfilled: skip the profile and note the skip in the journal once the task records
   exist. Never create one and never guess a location.
3. `.agent/kanban.md` - the board (current work status)
4. `.agent/memory/MEMORY.md` - project judgments

## Task start

Tasks are created by the human by default. The coordinator adds a board entry only on
explicit human authorization, and records that authorization in the journal's
`## Decisions` once the task records exist. Without it, ask the human first.

1. Read `.agent/kanban.md`; take the chosen task and move it Backlog -> WIP.
   If it is not on the board and the human has not authorized the coordinator to add
   it, ask the human.
2. Create `.agent/tasks/{task}/` and copy the `plan.md` and `journal.md` templates
   from the skill's `assets/`.
3. Enter the `task-workflow` skill at the **Plan** phase.

## Skills

| Skill | Role |
|---|---|
| `task-workflow` | The whole tracked lifecycle: Plan -> Execute -> Verify -> Submit -> Wrap-up. Memory maintenance, the user profile, and handoff notes are references inside it. |

Load on trigger via the host agent's skill mechanism. Full rules in the skill.

---

## Overrides of task-workflow

<!-- Deviations from the skill's defaults go under this exact heading; the skill reads
     them before applying those defaults. The user-profile path above is an ordinary
     declaration - keep it there, do not repeat it here. Existing project choices,
     such as memory storage and tracking, remain project-owned. Allowed here: only the
     project-memory admission thresholds (`references/knowledge.md`, not the
     user-profile admission rules), delegation preferences (subagents allowed?,
     changed-file threshold), stricter task-entry defaults. Everything else - explicit
     human authorization, phases and rounds, preflight, role output and write contracts,
     degraded/untested labels, host permissions - stays as the skill defines it. An
     unresolved conflict is a question for the human, not a silent bypass.

- memory admission (project memory only): <fill in per project>
-->

<!-- Project customization: add project-specific conventions, environment notes, hard constraints below -->

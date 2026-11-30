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

1. This file - project structure, the declared user profile, the optional task source
   and default baseline, and overrides.
2. The user profile at the path declared here (`<fill in per project>`, relative to
   the repository root or `~` per the host). No declaration, or the placeholder still
   unfilled: skip the profile and note the skip in the journal once the task records
   exist. Never create one and never guess a location.
3. `.agent/kanban.md` - the board (current work status)
4. `.agent/memory/MEMORY.md` - project judgments
5. Any declared project checks - the exact commands Verify runs
   (`references/verify-phase.md`). No declaration: Verify uses only the checks a plan
   names.

<!-- Optional declarations, plain prose - uncomment and fill in if they apply, or
     delete this block. The skill reads them as project facts, not as a schema and not
     as an override; leaving them out is valid, and the coordinator then asks the human
     instead of inferring.

## Task source and baseline

- Task source: the Backlog entries in `.agent/kanban.md`. The coordinator reads this
  source only and never infers a tracker from a task ID.
- Default baseline: `origin refs/heads/main`. The coordinator fetches exactly this
  remote and full ref and records the commit SHA it read.

## Project checks

- `npm test` - required, whole repo, Node 20 locally and in CI.
- `npm run lint` - required, changed files only, same environment.
- The CI job `unit` - required, the pipeline of the merge request's commit.
- A benchmark script - advisory, manual runs only, developer machine.

-->

## Task start

Tasks are created by the human by default. The coordinator adds a board entry only on
explicit human authorization, and records that authorization in the journal's
`## Decisions` once the task records exist. Without it, ask the human first.

1. Run the skill's **Prepare** contract (`references/prepare-phase.md`): read the
   declared task source and record a verified baseline. Both are read-only, and the
   facts are reported in chat until the task records exist.
2. Read `.agent/kanban.md`; take the chosen task and move it Backlog -> WIP.
   If it is not on the board and the human has not authorized the coordinator to add
   it, ask the human.
3. Create `.agent/tasks/{task}/` and copy the `plan.md` and `journal.md` templates
   from the skill's `assets/`, then file the Prepare summary under `## Findings`.
4. Enter the `task-workflow` skill at the **Plan** phase.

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

# {Project Name} Agent Workflow

This project uses the task-based agent coding workflow, delivered as the
`task-workflow` skill. That skill is the entry point and owns the phase rules. This
file declares project-specific structure, coding conventions, and verification checks.

## Directory structure

```
.agent/
├── kanban.md               # local board (Backlog + WIP + In Review + Completed)
├── tasks/                  # active & in-review tasks
│   ├── {task-id title}/    # or {yyyy-MM-dd title} when there is no external ID
│   │   ├── plan.md
│   │   ├── journal.md
│   │   └── review.md
│   └── completed/          # archived tasks (moved here once merged or locally closed)
│       └── index.md        # full completed-task history
└── memory/                 # project memory store
    ├── MEMORY.md           # judgment index (retrieval entry point)
    └── {yyyy-MM-dd} {entry}.md  # case files
```

## Read before starting

1. This file - project structure, user-profile path, external task sources, baseline
   branch, coding standards, ADR/changelog locations, project checks, and overrides.
2. The user profile at the path declared here (`<fill in per project>`, relative to
   the repository root or `~` per the host). No declaration, or placeholder still
   unfilled: skip the profile and note the skip in `journal.md`. Never create one or
   guess a location.
3. `.agent/kanban.md` - the local board (current work status)
4. `.agent/memory/MEMORY.md` - project judgments
5. Coding standards & fast verification checks declared below (or discovered from repo
   configs/manifests during Plan/Execute).

<!-- Optional project declarations - uncomment and adapt what applies, or remove.

## Task source, baseline, and knowledge homes

- External task sources: {e.g., Jira project PROJ / Feishu task table / Linear team},
  falling back automatically to `.agent/kanban.md` when not configured or unmatched.
- Default baseline: `origin/master` (or `origin/main`). Prepare aligns the local
  checkout via `git pull --ff-only` when clean, and warns the human if the worktree is
  dirty or diverged so human and agent always read the same local code.
- Coding standards: {e.g., `docs/coding-style.md`, ESLint + Prettier configs}. Both
  `implementer` and `reviewer` align code with these rules.
- Local ADR directory: `docs/adr/` (project-local architectural decision records).
- Changelog: `CHANGELOG.md` (updated during Wrap-up for notable changes).
- Memory tracking: `.agent/memory/` is {committed with the repository | gitignored}.

## Project checks (fast verification channels)

- `npm run build` / `npm run typecheck` - required, compile & type safety.
- `npm test` - required, unit & regression test suite.
- `npm run lint` - required, static lint rules.
- `npx prettier --check .` - required, code formatting consistency.
- Benchmark script - advisory, manual runs only, developer machine.

-->

## Task start

When the human asks to start a task (e.g., `"start task PROJ-123"` / `"开始做 XXX 任务"`):

1. Run **Prepare** (`references/prepare-phase.md`):
   - Extract task context from direct prompt details -> external project/task sources ->
     fallback `.agent/kanban.md`.
   - Align the local Git baseline (`git checkout <base> && git pull --ff-only` when
     clean; warn the human if dirty or diverged).
   - Sweep any already-merged `In Review` tasks to `.agent/tasks/completed/`.
2. Update `.agent/kanban.md` (`Backlog -> WIP`, or add a new `WIP` entry) and create
   `.agent/tasks/{task}/` from `assets/plan.md` and `assets/journal.md` automatically
   without asking for separate board permission.
3. Enter `task-workflow` at **Plan**: clarify ambiguities -> explore code, coding
   standards & fast checks -> rate **Complexity (`L1`–`L4`)** -> auto-finalize `L1`,
   iterate `L2`/`L3` plan with the human, or let the human steer architecture on `L4`
   while the coordinator drafts the plan & breakdown -> Execute -> Verify (fast checks +
   parallel multi-angle review) -> Human local confirmation -> **Wrap-up & Submit**.

## Skills

| Skill | Role |
|---|---|
| `task-workflow` | End-to-end tracked lifecycle: Prepare -> Plan -> Execute -> Verify -> [Human Confirm] -> Wrap-up -> Submit. Memory curation, user profile, and handoff notes live in its `references/`. |

Load on trigger via the host agent's skill mechanism. Full rules in the skill.

---

## Overrides of task-workflow

<!-- Supported deviations from the skill's defaults belong under this exact heading.
     Allowed here: project-memory admission thresholds (`references/knowledge.md`, not
     user-profile rules), delegation preferences (subagents allowed?, stricter
     complexity gates such as requiring human plan sign-off on L1), and stricter entry
     or publication defaults. Protected rules - zero-guessing on ambiguity, L2/L3 plan
     approval, L4 human architectural sign-off, preflight, human confirmation before
     Wrap-up/Submit, role write contracts, honest degraded/untested labels - cannot be
     silently bypassed.

- memory admission (project memory only): <fill in per project>
-->

<!-- Project customization: add project-specific conventions, environment notes, hard constraints below -->

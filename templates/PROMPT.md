## Task-Based Agent Coding Workflow

Tasks are organized under `.agent/tasks/` per project. The kanban board
at `.agent/kanban.md` tracks Backlog, WIP, and recent Completed. Experience
is distilled into `.agent/memory/` at task close. User-level preferences
are stored globally at `~/.agents/user-profile.md`.

### Directory layout

    .agent/
    ├── kanban.md               # project kanban (Backlog + WIP + Completed)
    ├── tasks/                      # active tasks
    │   ├── {jira-id title}/        # or {yyyy-mm-dd title} when no Jira
    │   │   ├── plan.md             # plan, change list, verification
    │   │   ├── journal.md          # raw observations, failures, detours
    │   │   └── handoff.md          # handoff letter (produced by handoff skill)
    │   └── completed/              # archived tasks
    │       └── index.md            # full completed-task history
    └── memory/
        ├── MEMORY.md               # judgment index (retrieval entry point)
        └── {yyyy-MM-dd} {entry}.md # case files (evidence)

### Global resources

- `~/.agents/agent-workflow/skills/` — shared skills (wrap-up, handoff, memory-curation, user-profile)
- `~/.agents/agent-workflow/templates/` — project scaffolding templates
- `~/.agents/user-profile.md` — global user profile (cross-project)

### Task lifecycle

**Start:**
1. Read `.agent/kanban.md` — check Backlog and WIP
2. If task is in Backlog → move to WIP; if new → add entry to WIP
3. `mkdir -p .agent/tasks/{jira-id title}/` (or `{yyyy-mm-dd title}` without Jira)
4. Copy `plan.md` and `journal.md` from `~/.agents/agent-workflow/templates/`
5. Write `plan.md`: goal, plan, verification approach
6. Read `~/.agents/user-profile.md` and `.agent/memory/MEMORY.md`

**During:**
- Append raw observations (symptoms, failures, detours) to `journal.md`
- Do NOT judge whether observations qualify for memory — that is wrap-up's job
- Do NOT start `wrap-up`, `handoff`, or `memory-curation` mid-task

**Session interruption (task unfinished):**
- Invoke `handoff` skill to produce `handoff.md` — summarizes what happened
  this session so the next agent can quickly grasp progress and continue
- `handoff` is independent from `wrap-up`; it only writes the letter, no triage

**Wrap up (task finished):**
- Invoke `wrap-up` skill to distill worth-noting information, triage into
  project memory (`memory-curation` skill) or user profile (`user-profile`
  skill), archive the task to `.agent/tasks/completed/`, and update kanban
  (WIP → Completed) + completed index

### Skills

| Skill           | Role                                         | When                            |
| --------------- | -------------------------------------------- | ------------------------------- |
| handoff         | Session interruption: baseline + read journal + write handoff.md | Session ends before task is finished |
| wrap-up         | Task completion: journal → triage → memory + profile → archive → kanban | Task is validated and finished |
| memory-curation | Case format, admission, dedup, health checks | Delegated by wrap-up, or standalone write/retrieve |
| user-profile    | Global user profile maintenance              | Delegated by wrap-up, or user says "record my preference" |

Skills live in `~/.agents/agent-workflow/skills/{name}/SKILL.md`. Load when triggered; do not reproduce their rules here.

### Key behavioral rules

- **Memory at wrap-up only.** Batch review reveals cross-observation patterns; case-by-case writing produces empty truisms.
- **Journal is not committed.** Handoff's "Unverified" section must reconcile with journal's "Pending verification" list — a miss is permanent loss.
- **Do not backfill sparse journal.** Distilling from backfill produces cases with fake evidence — worse than not writing.
- **Kanban is co-maintained.** Human and agent both read and update. Agent moves Backlog → WIP at task start, WIP → Completed at wrap-up.
- **Archive by directory move**, not status lines. `ls .agent/tasks/` shows only active tasks.

### Adopt in a new project

    cp -r ~/.agents/agent-workflow/templates/* .agent/
    # Edit .agent/AGENTS.md — fill in project name, add project-specific conventions

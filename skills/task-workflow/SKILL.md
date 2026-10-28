---
name: task-workflow
description: Orchestrate a tracked coding task end to end - plan, execute, verify, submit, and wrap-up - delegating phases to isolated contexts. Use when starting or resuming a task that lives under `.agent/tasks/`, when the user says "start task <id>", "work on <jira-id>", "pick up <task>", or asks to continue a tracked task.
---

# Task Workflow

A single entry point for tracked work. The **coordinator** - the main agent - owns
the task end to end: it runs the phases, delegates work to isolated contexts, keeps
the task directory current, and is the only interface to the human.

Deliverables, not dialogue: every phase leaves an artifact on disk.

## Task layout

    .agent/tasks/{jira-id title}/     # or {yyyy-MM-dd title} when there is no Jira
    ├── plan.md      # plan, acceptance criteria (the journal owns live phase and evidence)
    ├── journal.md   # the coordinator's live record (see Journal sections)
    └── review.md    # verdicts from the verify phase

    .agent/tasks/completed/           # archive
    .agent/kanban.md                  # the board
    .agent/memory/MEMORY.md           # project judgments (see knowledge.md)

## Entry

Tasks are created by the human on the board. The coordinator never invents one.

1. Read `.agent/kanban.md`; take the chosen task and move it Backlog -> WIP.
   If it is not on the board, ask the human to add it - do not add it yourself.
2. Read `~/.agents/user-profile.md` and `.agent/memory/MEMORY.md`.
3. Create `.agent/tasks/{task}/`; copy `assets/plan.md` and `assets/journal.md` in.
4. Enter the state machine at **Plan**.

To resume a task that already has a directory, read the `## Status` section of its
`journal.md` and re-enter at the phase it names.

## State machine

    Plan -> [preflight] -> Execute -> Verify -> Submit -> (In Review) -> Wrap-up

Phases are **re-enterable**; there are no hardcoded back-edges. When work must be
redone, the coordinator picks the *earliest* phase needing revision - wrong code
returns to Execute, wrong acceptance criteria return to Plan. Every re-entry is a
new round and is appended to the journal's `## Log`.

- **Plan** - clarify with the human, decide whether to explore, explore if needed,
  draft the plan, iterate with the human, finalize. No project code is touched.
  Details: `references/plan-phase.md`.
- **Preflight** - the gate into Execute (below).
- **Execute** - implement the finalized plan. Details: `references/execute-phase.md`.
- **Verify** - independent review against the plan's acceptance steps.
  Details: `references/verify-phase.md`.
- **Submit** - commit, push, open the merge request. Details: `references/submit-phase.md`.
- **In Review** - asynchronous; the human reviews the merge request. Tracked by the
  board's `In Review` column. Not an agent phase.
- **Wrap-up** - distill and archive. Details: `references/wrap-up.md`.

### Preflight (the gate into Execute)

Do not start implementation until all of these hold:

1. **VCS present** - is the working directory a repository? If not, skip 2-3 and
   confirm with the human before proceeding.
2. **Worktree clean** - no unrelated uncommitted changes. If dirty, resolve first
   (stash, set aside, or abort); never switch branches over a dirty tree.
3. **Branch in place** - the current branch is the one this task should use. If
   not, check it out.
4. **Plan finalized** - `plan.md` is marked `Status: final`. If not, return to Plan.

## Delegation and isolation

**Delegate** when the predicted number of changed files exceeds **N** (default 3),
or the work needs to read many files, or it would otherwise flood the coordinator's
context. Small tasks may be done entirely by the coordinator.

**Isolate into a fresh context** when:

- *independence* is required - a reviewer must never share the implementer's reasoning;
- *context hygiene* - exploration over a large codebase, or a large diff;
- the work is *parallel* and independent.

When the coordinator fills every role itself, a self-performed verify must be marked
in the journal as **degraded** (no independent reviewer).

## Roles

Three delegable roles, defined in `references/roles.md`:

| Role | Purpose | Write scope |
|---|---|---|
| explorer | gather plan-ready context | none (read-only) |
| implementer | implement the plan | project code |
| reviewer | independent verification | none (read-only) |

The coordinator is the main agent and has no brief. To fill a role, load its brief
into an isolated context together with the task details; the delegation mechanism
itself is the host agent's concern, not this skill's.

## Journal sections

`journal.md` is the coordinator's live record and the resume anchor:

- `## Status` - current phase + round. The single source of truth for where the task is.
- `## Decisions` - decisions and open trade-offs, chronological.
- `## Findings` - exploration output.
- `## Pending verification / decisions` - unresolved items. Never lose this list.
- `## Log` - append-only, one block per round.
- `## handoff notes` - written before a session ends with work unfinished
  (`references/handoff-notes.md`).

All exploration findings, test evidence, and the merge-request link land here - the
workflow adds no other side files.

## Artifacts and references

Templates live in `assets/`; copy them into the task directory, do not edit them in place:

    assets/AGENTS.md   assets/kanban.md   assets/plan.md   assets/journal.md
    assets/review.md   assets/MEMORY.md   assets/completed-index.md

References live in `references/` and are read only when the situation calls for it:

| Read this | When |
|---|---|
| `references/plan-phase.md` | entering Plan |
| `references/execute-phase.md` | entering Execute |
| `references/verify-phase.md` | entering Verify |
| `references/submit-phase.md` | entering Submit |
| `references/wrap-up.md` | entering Wrap-up |
| `references/roles.md` | about to fill the explorer, implementer, or reviewer role |
| `references/knowledge.md` | writing or retrieving project memory (at wrap-up, or a memory query) |
| `references/user-profile.md` | updating the global user profile |
| `references/handoff-notes.md` | a session is ending with the task unfinished |

## Session end

If a session ends with the task unfinished, write `## handoff notes` per
`references/handoff-notes.md` before stopping.

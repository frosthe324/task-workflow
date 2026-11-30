---
name: task-workflow
description: Orchestrate a tracked coding task end to end - plan, execute, verify, submit, and wrap-up - delegating phases to isolated contexts. Use when starting or resuming a task that lives under `.agent/tasks/`, when the user says "start task <id>", "work on <jira-id>", "pick up <task>", or asks to continue a tracked task.
---

# Task Workflow

A single entry point for tracked work. The **coordinator** - the main agent - owns
the task end to end: it runs the phases, delegates work to isolated contexts, keeps
the task directory current, and is the only interface to the human.

Deliverables, not dialogue: every phase leaves an artifact on disk.

## Writing style

Internal prose - `plan.md`, `journal.md`, `review.md`, handoff notes, and memory
files - prefers the `caveman` skill when the host offers it: read that skill, then
write at its default level. This is an explicit opt-in for these persisted records,
which `caveman` otherwise leaves in normal prose.

- No `caveman` available: write in the project language and default style. Never wait
  on it, ask the human to install it, or install it yourself.
- An explicit human style instruction wins.
- Clarity beats brevity: keep negation, constraints, reasons, exact commands and
  results, evidence, and pending items at full fidelity.
- Scope is these task records and project memory. Code and code comments, commit
  messages, and outward merge-request text keep their own conventions. The choice is
  per repository, never a machine-wide or global-agent setting.
- Delegation carries it: state it in the loaded brief of an explorer, implementer, or
  reviewer. It shapes prose only - role contracts, permissions, and write scopes stay
  as `references/roles.md` defines them.

## Task layout

    .agent/tasks/{jira-id title}/     # or {yyyy-MM-dd title} when there is no Jira
    ├── plan.md      # plan, acceptance criteria (the journal owns live phase and evidence)
    ├── journal.md   # the coordinator's live record (see Journal sections)
    └── review.md    # verdicts from the verify phase

    .agent/tasks/completed/           # archive
    .agent/kanban.md                  # the board
    .agent/memory/MEMORY.md           # project judgments (see knowledge.md)

## Entry

Read the project's `.agent/AGENTS.md` first: it declares the user-profile location,
default-policy deviations (see Project overrides), and optionally the project's task
source and default baseline. Relative paths resolve from the repository root; `~`
follows the host's home-directory convention.

**Prepare** is the entry contract for a new task, and `references/prepare-phase.md`
owns its order: read-only intake and a verified baseline first, then the board and
record writes. Read it before starting a new task.

Tasks are created by the human by default. The coordinator adds a board entry only on
explicit human authorization, and records that authorization in the journal's
`## Decisions` once the task records exist. Without that authorization, ask the human
first.

To resume a task that already has a directory:

1. Take a fresh local snapshot - not the snapshot from session start:
   `git status --short && git log --oneline -5` (non-Git: note the VCS state). Resume
   runs no intake and no baseline fetch, and performs no checkout, switch, or stash.
2. Read `## Status` and `## handoff notes` in its `journal.md`. `## Status` stays
   authoritative.
3. A legacy `handoff.md` in the task directory is read only if it is already there.
   It is context, not a standard artifact: never create it, never maintain it beside
   the journal. Reconcile its stale or conflicting content against the fresh baseline
   and the journal - it never silently overrides `## Status`.
4. Re-enter the state machine at the phase `## Status` names.

## State machine

    Plan -> [preflight] -> Execute -> Verify -> Submit -> (In Review) -> Wrap-up

Phases are **re-enterable**; there are no hardcoded back-edges. When work must be
redone, the coordinator picks the *earliest* phase needing revision - wrong code
returns to Execute, wrong acceptance criteria return to Plan. Every re-entry is a
new round and is appended to the journal's `## Log`.

Clarification is one policy wherever it happens: the first **Clarify**, a feedback
round that raises new ambiguity, and a return to Plan after Execute or Verify all
follow `references/plan-phase.md`. Reopen only the affected branches, keep settled
answers that still hold, and take a clear code-only fix straight to Execute.

- **Prepare** - entry contract for a new task: read-only intake and a verified
  baseline, then the board and record writes. Not a persisted phase.
  Details: `references/prepare-phase.md`.
- **Plan** - clarify with the human, pick a risk route (direct, standard, elevated)
  separately from the effort size, explore if needed, critique the spec on the elevated
  route, draft the plan, iterate with the human, finalize. No project code is touched.
  Details: `references/plan-phase.md`.
- **Preflight** - the gate into Execute (below).
- **Execute** - implement the finalized plan. Details: `references/execute-phase.md`.
- **Verify** - two tracks recorded separately: the engineering checks the project and
  the plan name, and independent review of each acceptance step. Details:
  `references/verify-phase.md`.
- **Submit** - commit, then either a local-only hold or an authorized push and draft
  merge request. Details: `references/submit-phase.md`.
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

If the host or the project cannot or may not isolate a context, that is a documented
fallback, not a silent substitution: the coordinator performs the role's work itself
under the same output contract and write limits as `references/roles.md` defines,
records it in the journal as degraded, and for a review reports **no independent
reviewer**. Do not describe such work as fresh or independent, and mark checks it
could not perform `untested`. Task records stay coordinator-owned - the fallback is
coordinator capacity, and it grants no implementer write scope over `.agent/`.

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

Neither Verify track needs a fourth role: the engineering checks are commands run
through any allowed host capability, and the elevated-route spec critique is a scoped
use of the explorer brief.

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
| `references/prepare-phase.md` | preparing a new task: intake and baseline |
| `references/plan-phase.md` | entering Plan |
| `references/execute-phase.md` | entering Execute |
| `references/verify-phase.md` | entering Verify |
| `references/submit-phase.md` | entering Submit |
| `references/wrap-up.md` | entering Wrap-up |
| `references/roles.md` | about to fill the explorer, implementer, or reviewer role |
| `references/knowledge.md` | writing or retrieving project memory (at wrap-up, or a memory query) |
| `references/user-profile.md` | updating the user profile (path declared in `.agent/AGENTS.md`) |
| `references/handoff-notes.md` | a session is ending with the task unfinished |

## Project overrides

The user-profile path is an ordinary declaration in `.agent/AGENTS.md`, not an
override: state it once (the template uses Read before starting). Choices already
left to the project, such as memory storage and tracking, remain project-owned.

Other supported default changes belong under the exact heading
`## Overrides of task-workflow`; the project template carries no active overrides
(the commented examples there are inactive).

- the project-memory admission thresholds (`references/knowledge.md`) - never the
  user-profile admission rules (`references/user-profile.md`);
- delegation preferences: whether subagents are allowed at all, and the changed-file
  threshold;
- stricter task-entry defaults - never laxer ones.

Nothing else. This is not a blanket "any reference may be overridden" rule. It leaves
untouched: explicit human authorization, phase and round semantics, the preflight
gate, the role output and write contracts in `references/roles.md`, honest degraded and
`untested` labels, and the host's own permission model. The rules stay host-agnostic -
an override declares project facts, not one host's priority mechanics, plugins, or
agent framework.

An override that conflicts with a protected rule is unresolved: ask the human. Never
bypass one silently.

## Session end

If a session ends with the task unfinished, write `## handoff notes` per
`references/handoff-notes.md` before stopping.

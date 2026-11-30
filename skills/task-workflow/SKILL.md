---
name: task-workflow
description: Orchestrate a tracked coding task end to end - prepare, plan, execute, verify, wrap-up, and submit - delegating phases to isolated contexts based on task complexity. Use when starting or resuming a task under `.agent/tasks/`, when the user says "start task <id>", "work on <jira-id>", "pick up <task>", "开始做 <task> 任务", or asks to continue or wrap up a tracked task.
---

# Task Workflow

A single entry point for tracked work. The **coordinator** - the main agent - owns
the task end to end: it runs the phases, assesses complexity, delegates work to
isolated contexts, keeps the task directory current, and is the only interface to
the human.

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
  messages, ADRs, `CHANGELOG.md`, and outward merge-request text keep their own
  conventions. The choice is per repository, never a machine-wide or global-agent
  setting.
- Delegation carries it: state it in the loaded brief of an explorer, implementer, or
  reviewer. It shapes prose only - role contracts, permissions, and write scopes stay
  as `references/roles.md` defines them.

## Task layout

    .agent/tasks/{task-id title}/     # or {yyyy-MM-dd title} when there is no external ID
    ├── plan.md      # complexity spec, plan, acceptance criteria (journal owns live status)
    ├── journal.md   # the coordinator's live record (see Journal sections)
    └── review.md    # verdicts from the verify phase

    .agent/tasks/completed/           # archive (moved here once merged or locally closed)
    .agent/kanban.md                  # the local board
    .agent/memory/MEMORY.md           # project judgments (see knowledge.md)

## Entry

Read the project's `.agent/AGENTS.md` first: it declares the user-profile location,
optional external task sources, default baseline branch, ADR/changelog locations,
project checks, and default-policy deviations (see Project overrides). Relative paths
resolve from the repository root; `~` follows the host's home-directory convention.

**Prepare** is the entry contract for a new task (`references/prepare-phase.md`):

1. **Task source priority**: direct user prompt details -> external project/task data
   sources (e.g., Jira, Feishu/Lark, Linear, GitHub/GitLab Issues as declared or
   accessible via host tools) -> automatic fallback to `.agent/kanban.md`.
2. **Workspace baseline alignment**: check local Git status and align the workspace
   to the latest commit on the base branch (`master`/`main` or project-declared base)
   via `git pull --ff-only` when clean, so the human and the agent read the exact same
   local code. If the worktree is dirty, on unpushed work, or diverged/behind in a way
   that cannot fast-forward cleanly, warn the human to clean up or confirm before
   proceeding.
3. **Autonomous board & task setup**: when the human asks to start a task, the
   coordinator updates `.agent/kanban.md` (`Backlog -> WIP`, or adds a new `WIP`
   entry) and creates `.agent/tasks/{task}/` without asking for separate permission.

To resume a task that already has a directory:

1. Take a fresh local snapshot - not the snapshot from session start:
   `git status --short && git log --oneline -5` (non-Git: note the VCS state). Resume
   runs no intake and performs no automatic branch switch or pull.
2. Read `## Status` and `## handoff notes` in its `journal.md`. `## Status` stays
   authoritative.
3. Re-enter the state machine at the phase `## Status` names.

## State machine

    Prepare -> Plan -> [Preflight] -> Execute -> Verify -> [Human Confirm] -> Wrap-up -> Submit -> (In Review)

Phases are **re-enterable**; there are no hardcoded back-edges. When work must be
redone, the coordinator picks the *earliest* phase needing revision - wrong code
returns to Execute, wrong acceptance criteria return to Plan. Every re-entry is a
new round and is appended to the journal's `## Log`.

Clarification follows one policy wherever it happens: initial **Clarify**, a plan
iteration that raises new ambiguity, or a return to Plan after Execute or Verify all
follow `references/plan-phase.md`. Never guess missing requirements; reopen only the
affected branches, keep settled answers that still hold, and take a clear code-only
fix straight to Execute.

- **Prepare** - entry contract for a new task: intake (external source -> `kanban.md`
  fallback), baseline alignment on the mainline branch, passive archive sweep of
  merged `In Review` tasks, and autonomous `WIP` board + task-directory setup.
  Details: `references/prepare-phase.md`.
- **Plan** - clarify missing requirements with the human (only when needed), explore
  the codebase (including coding standards and fast verification scripts), compute the
  single **Complexity Level (`L1`–`L4`)** from scientific engineering metrics, let the
  human decide architecture on `L4` while the coordinator drafts the plan and breakdown,
  auto-finalize `L1`, or iterate `L2`/`L3` with the human until approved. No project
  code is touched. Details: `references/plan-phase.md`.
- **Preflight** - the gate into Execute (below), including creating/switching to the
  task branch from the aligned baseline.
- **Execute** - implement the finalized plan aligned with project coding standards, and
  run fast verification channels (`build`, `typecheck`, `test`, `lint`, `format` /
  `prettier`) before handing off. Details: `references/execute-phase.md`.
- **Verify** - two tracks recorded separately: engineering checks (project-declared,
  plan-named, and fast repo channels like `build`/`test`/`lint`/`prettier`) +
  independent multi-angle review (`L2`+ dispatches **3 parallel `reviewer` subagents**
  covering *Intent & Correctness*, *Reuse, Simplicity & Coding Standards*, and
  *Efficiency*), followed by the coordinator's consolidated summary for human local
  confirmation. Details: `references/verify-phase.md`.
- **Wrap-up** - dedicated closeout step triggered right after the human confirms the
  verified results locally: distill reusable lessons into `.agent/memory/`, write
  approved project-local ADRs (and user-profile updates if declared), and update
  `CHANGELOG.md`. Details: `references/wrap-up.md`.
- **Submit** - executed at the end of Wrap-up: commit verified code + closeout docs on
  the task branch, push and open a **Draft MR** (or hold locally if requested), and
  transition task status `WIP`/`In Progress` -> `In Review` in `.agent/kanban.md` and
  the external tracker. Details: `references/submit-phase.md`.
- **In Review** - asynchronous; the human/team reviews and merges the MR. Once merged
  (detected passively on a later task's Prepare or reported by the human), the task
  directory is archived to `.agent/tasks/completed/` and moved to `Completed`.

### Preflight (the gate into Execute)

Do not start implementation until all of these hold:

1. **VCS present** - is the working directory a repository? If not, skip 2-3 and
   confirm with the human before proceeding.
2. **Worktree clean** - no unrelated uncommitted changes (other than untracked `.agent/`
   task files when `.agent/` is gitignored; if `.agent/` is tracked, keep task-branch
   commits scoped cleanly). Never switch branches over dirty project files.
3. **Task branch in place** - create or check out the dedicated task branch (e.g.,
   `feat/{task-id}` or the project's branch naming convention) off the aligned
   baseline commit. Never commit task code directly onto `master`/`main` unless the
   human explicitly asks.
4. **Plan finalized** - `plan.md` carries its `Complexity` rating and `Status: final`
   (auto-finalized for unambiguous `L1`; human-approved for `L2`/`L3`).

## Complexity-driven governance and delegation

After Clarify and codebase exploration, Plan assigns a single **Complexity Level
(`L1`–`L4`)** using five software-engineering indicators (dispersion, coupling
$C_a$/$C_e$, blast radius & reversibility, Cynefin determinism, verification oracle
readiness; full rubric in `references/plan-phase.md`). That single rating governs
human gates and role delegation end to end:

| Complexity | Explore | Plan gate | Execute | Verify (`reviewer`) |
|---|---|---|---|---|
| **`L1` (Low)** | Coordinator reads directly (`explorer` if search widens) | **Auto-finalize** after consistency check (no extra pause) | Coordinator directly or `implementer` (with coding standards + fast checks) | Fast/declared checks + 1 isolated `reviewer` covering all 3 lenses (degraded self-review only for trivial docs/typos) |
| **`L2` (Medium)** | Isolated `explorer` | **Human review & approval** (multi-round if needed) | Isolated `implementer` (with coding standards + fast checks) | Fast/declared checks + **3 parallel isolated `reviewer` subagents** (Intent / Reuse & Standards / Efficiency) |
| **`L3` (High)** | Isolated `explorer` + read-only spec/risk critique | **Multi-round human refinement & approval** | Isolated `implementer` (wave-sharded if needed, with coding standards + fast checks) | Fast/declared checks + **3 parallel isolated `reviewer` subagents** (Intent / Reuse & Standards / Efficiency) |
| **`L4` (Extreme)** | Isolated `explorer` to map boundaries & options | **Human decides architecture & steers direction; coordinator drafts `plan.md` & task breakdown** for approval | Isolated `implementer` (per approved breakdown, or split sub-tasks) | Fast/declared checks + **3 parallel isolated `reviewer` subagents** |

**Isolate into a fresh context** when:

- *independence* is required - a reviewer must never share the implementer's reasoning;
- *context hygiene & sharp focus* - exploration over a codebase, `L2`+ implementation,
  or splitting `L2`+ review into parallel single-lens subagents so attention does not
  dilute;
- the work is *parallel* and independent (such as the 3 parallel Verify review lenses,
  disjoint exploration targets, or independent `L3` execution waves).

If the host or the project cannot or may not isolate a context, that is a documented
fallback, not a silent substitution: the coordinator performs the role's work itself
under the same output contract and write limits as `references/roles.md` defines,
records it in the journal as **degraded**, and for a review reports **no independent
reviewer**. Do not describe such work as fresh or independent, and mark checks it
could not perform `untested`. Task records stay coordinator-owned.

## Roles

Current delegable role matrix, defined in `references/roles.md` (extensible as future
workflow tracks such as dedicated QA evolve):

| Role | Purpose | Write scope |
|---|---|---|
| explorer | gather codebase context & run read-only `L3` spec/risk checks | none (read-only) |
| implementer | implement the finalized plan | project code |
| reviewer | independent acceptance & code verification | none (read-only) |

The coordinator is the main agent and has no brief. To fill a role, load its brief
into an isolated context together with the task details; the delegation mechanism
itself is the host agent's concern, not this skill's.

## Journal sections

`journal.md` is the coordinator's live record and the resume anchor:

- `## Status` - current phase + round + complexity (and MR link once submitted). The
  single source of truth for where the task is.
- `## Decisions` - complexity rationale, architectural choices, and settled decisions,
  chronological.
- `## Findings` - intake summary, baseline provenance, and exploration output.
- `## Pending verification / decisions` - unresolved items. Never lose this list.
- `## Log` - append-only, one block per round.
- `## handoff notes` - written before a session ends with work unfinished
  (`references/handoff-notes.md`).

All exploration findings, test evidence, and the merge-request link land here - the
workflow adds no other side files inside the task directory.

## Artifacts and references

Templates live in `assets/`; copy them into the task directory, do not edit them in place:

    assets/AGENTS.md   assets/kanban.md   assets/plan.md   assets/journal.md
    assets/review.md   assets/MEMORY.md   assets/completed-index.md

References live in `references/` and are read only when the situation calls for it:

| Read this | When |
|---|---|
| `references/prepare-phase.md` | starting a new task: intake, baseline alignment, board setup |
| `references/plan-phase.md` | entering Plan (clarify, explore, complexity rubric, plan gate) |
| `references/execute-phase.md` | entering Execute |
| `references/verify-phase.md` | entering Verify and preparing the human review summary |
| `references/wrap-up.md` | human confirmed locally -> distilling lessons, ADRs, changelog, archiving |
| `references/submit-phase.md` | committing, pushing Draft MR, and syncing tracker status |
| `references/roles.md` | about to fill the explorer, implementer, or reviewer role |
| `references/knowledge.md` | writing or retrieving project memory (at wrap-up, or a memory query) |
| `references/user-profile.md` | updating the user profile (path declared in `.agent/AGENTS.md`) |
| `references/handoff-notes.md` | a session is ending with the task unfinished |

## Project overrides

Ordinary project declarations live in `.agent/AGENTS.md` (user-profile path, external
task sources, default baseline branch, local ADR directory, `CHANGELOG.md` convention,
project checks, and `.agent/memory/` storage policy).

Deviations from default workflow thresholds belong under the exact heading
`## Overrides of task-workflow`:

- project-memory admission thresholds (`references/knowledge.md`) - never the
  user-profile admission rules (`references/user-profile.md`);
- delegation preferences: whether subagents are allowed, or stricter complexity gates
  (for example, requiring human plan approval even on `L1`);
- stricter task-entry or publication defaults.

Protected invariants that overrides cannot silently bypass: zero-guessing on ambiguous
requirements, `L2`/`L3` human plan approval, `L4` human architectural sign-off, the
preflight gate, human local confirmation before Wrap-up/Submit, role write contracts in
`references/roles.md`, honest degraded and `untested` labels, and the host's permission
model. An override that conflicts with a protected rule is unresolved: ask the human.

## Session end

If a session ends with the task unfinished (before Wrap-up/Submit completes), write
`## handoff notes` per `references/handoff-notes.md` before stopping.

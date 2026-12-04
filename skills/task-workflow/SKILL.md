---
name: task-workflow
description: Orchestrate a tracked coding task end to end - prepare, plan, implement, verify, wrap-up, and submit - delegating phases to isolated contexts based on task complexity. Use when starting or resuming a task under `.agent/tasks/`, when the user says "start task <id>", "work on <jira-id>", "pick up <task>", "开始做 <task> 任务", or asks to continue or wrap up a tracked task.
---

# Task Workflow

A single entry point for tracked work. The **coordinator** - the main agent - owns the
task end to end: it runs the phases, assesses complexity, delegates to isolated
contexts, keeps the task directory current, and is the only human interface.
Deliverables, not dialogue: every phase leaves an artifact on disk.

## Writing style

Internal prose - `plan.md`, `journal.md`, `review.md`, handoff notes, memory files -
prefers the `caveman` skill when offered: read it, then write at its default level. An
explicit opt-in for these records, which `caveman` otherwise leaves in normal prose.

- No `caveman` available or an explicit human style instruction: write in the project
  language and default style; never wait on it, ask the human to install it, or install
  it yourself.
- Clarity beats brevity: keep negation, constraints, reasons, exact commands and
  results, evidence, and pending items at full fidelity.
- Scope: these task records and project memory only. Code, comments, commit messages,
  ADRs, `CHANGELOG.md`, outward merge-request text keep their own conventions - per
  repository, never machine-wide.
- Delegation carries it: state it in the loaded brief; it shapes prose only, while role
  contracts, permissions, and write scopes stay as `references/roles.md` defines them.

## Task layout

    .agent/tasks/{task-id title}/    # or {yyyy-MM-dd title} when there is no external ID
    ├── plan.md      # plan, acceptance criteria, complexity spec
    ├── journal.md   # the coordinator's live record (see Journal sections)
    └── review.md    # verdicts from the verify phase

    .agent/tasks/completed/          # archive (once merged or locally closed)
    .agent/kanban.md                 # the local board
    .agent/memory/MEMORY.md          # project judgments (see knowledge.md)

## Entry

No project setup file is required. Check optional project instruction files if present
(`AGENTS.md`, `CLAUDE.md`, `.agent/AGENTS.md`, or `.claude/CLAUDE.md` - skip cleanly
when absent) for project constraints, custom checks, external coding-standard sources,
or `## Overrides of task-workflow`. Relative paths resolve from the repo root; `~` per
the host's home convention.

**Defaults (inferred at runtime unless overridden):**

| Setting | Default |
|---|---|
| Task source | Direct prompt -> **Jira** (when configured / ticket ID given) -> `.agent/kanban.md` |
| Baseline branch | Repository default mainline (`origin/HEAD`, `origin/main` / `origin/master`) |
| Coding standards | Layered discovery by touched language (repo docs/configs -> declared external/host skill -> community fallback) |
| Verification checks | Inferred from repo manifests/configs/CI (`format`, `lint`, `build`/`typecheck`, `test`) + any declared checks |
| Knowledge & changelog | `.agent/memory/` (git tracking is the user's choice), `docs/adr/` (or `.agent/adr/`), `CHANGELOG.md` if maintained |
| User profile | Path declared in user's global `AGENTS.md`/`CLAUDE.md` (skip cleanly if undeclared; never guess or create implicitly) |

**Prepare** (`references/prepare-phase.md`) is the entry contract for a new task:
intake by priority chain (direct prompt -> declared external source -> `.agent/kanban.md`
fallback), baseline alignment to the latest base-branch commit so human and agent read
the same code (warn - never stash - when dirty, unpushed, or diverged), then
autonomous `Backlog -> WIP` board + `.agent/tasks/{task}/` setup without a separate
permission prompt.

To resume a task that already has a directory:

1. Take a fresh local snapshot (`git status --short && git log --oneline -5`; non-Git:
   note the VCS state). Resume runs no intake and no automatic branch switch or pull.
2. Read `## Status` and `## handoff notes` in its `journal.md`; `## Status` is
   authoritative.
3. Re-enter the state machine at the phase `## Status` names.

## State machine

    Prepare -> Plan -> Implement -> Verify -> [Human Confirm] -> Wrap-up -> Submit -> (In Review)

Phases are **re-enterable**; there are no hardcoded back-edges. When work must be
redone, the coordinator picks the *earliest* phase needing revision - wrong code
returns to Implement, wrong acceptance criteria return to Plan. Every re-entry is a new
round in the journal's `## Log`.

Clarification follows one policy wherever it happens (initial **Clarify**, a plan
iteration raising new ambiguity, or a return to Plan after Implement or Verify):
`references/plan-phase.md`. Never guess missing requirements; reopen only the affected
branches, keep settled answers that still hold, and take a clear code-only fix straight
to Implement.

- **Prepare** - intake, baseline alignment, archive sweep, declared coding-standards
  index, `WIP` board + task dir.
- **Plan** - clarify, explore code, resolve layered coding standards by touched
  language & fast checks, rate `L1`–`L4`, gate the plan; artifact `plan.md`.
- **Implement** - pass entry gate (clean tree, dedicated task branch, finalized plan;
  confirm first if non-VCS), implement against shared coding standards, and clear the
  hard completion gate (`format`/`lint`/`build`/`test`); code + `journal.md`.
- **Verify** - engineering checks + independent multi-angle review (sharing the same
  coding-standards list) -> `review.md` for human local confirmation.
- **Wrap-up** - closeout after confirmation: lessons, ADRs, `CHANGELOG.md`.
- **Submit** - commit, push a **Draft MR** (or hold locally), status -> `In Review`.
- **In Review** - team review; archive to `.agent/tasks/completed/` once merged
  (passively detected later, or reported by the human).

## Complexity-driven delegation

Plan assigns a single **Complexity Level (`L1`–`L4`)** from five engineering
indicators (dispersion, coupling $C_a$/$C_e$, blast radius & reversibility, Cynefin
determinism, verification oracle readiness; rubric: `references/plan-phase.md`):

| Complexity | Explore | Plan gate | Implement | Verify (checks + `reviewer`) |
|---|---|---|---|---|
| **`L1` (Low)** | Coordinator reads directly | **Auto-finalize** after consistency check (no extra pause) | Coordinator or isolated `implementer` | 1 isolated `reviewer`, all 3 lenses (A + B + C) |
| **`L2` (Medium)** | Isolated `explorer` | **Human review & approval** (multi-round if needed) | Isolated `implementer` | 1 isolated `reviewer`, all 3 lenses (A + B + C) |
| **`L3` (High)** | Isolated `explorer` + spec/risk critique | **Multi-round human refinement & approval** | Isolated `implementer`, wave-sharded | **3 parallel isolated `reviewer`s**, one lens each |
| **`L4` (Extreme)** | Isolated `explorer`, boundaries & triggers | **Stop & hand back to human**: abandon, reduce complexity (re-rate to `L1`–`L3`), or split into `L1`–`L3` sub-tasks | — *(does not enter Implement directly)* | — *(only after reducing/splitting to `L1`–`L3`)* |

**Isolate into a fresh context** for *independence* (a reviewer never shares the
implementer's reasoning), *context hygiene & focus* (`L2`+ implementation, codebase
exploration, single-lens review), or *parallelism* (3 concurrent review lenses,
disjoint exploration, independent `L3` waves).

**Fallback is never a silent substitution.** When the host cannot isolate a context or
run parallel subagents, `references/roles.md` defines the fallbacks: sequential isolated
contexts when only parallelism is unavailable (still independent), or a coordinator
self-check recorded as **degraded** with **no independent reviewer** and unperformable
checks marked `untested`. `.agent/` records stay coordinator-owned.

## Roles

Delegable roles, defined in `references/roles.md`:

| Role | Purpose | Write scope |
|---|---|---|
| explorer | gather context & run read-only `L3` spec/risk checks | none (read-only) |
| implementer | implement the finalized plan | project code |
| reviewer | independent acceptance & code verification | none (read-only) |

The coordinator has no brief; load a role's brief into an isolated context. The mechanism
is the host's concern.

## Journal sections

`journal.md` is the coordinator's live record and the resume anchor:

- `## Status` - phase + round + complexity (+ MR link once submitted); the single
  source of truth for where the task is.
- `## Decisions` / `## Findings` - complexity rationale, architecture choices, settled
  decisions; intake summary, baseline provenance, exploration output.
- `## Pending verification / decisions` - unresolved items. Never lose this list.
- `## Log` - append-only, one block per round; `## handoff notes` - before a session
  ends with work unfinished (`references/handoff-notes.md`).

Findings, test evidence, and the MR link land here - no other side files.

## Artifacts and references

Templates live in `assets/` (`kanban.md`, `plan.md`, `journal.md`, `review.md`,
`MEMORY.md`, `completed-index.md` - initialized into `.agent/` on demand; plus
`task-summary.md` - terminal-only confirmation brief template, never written into the
task directory). Never edit templates in place.

References live in `references/`, read only when needed:

| Read this | When |
|---|---|
| `references/prepare-phase.md` | new task: intake, baseline, board setup |
| `references/plan-phase.md` | entering Plan: clarify, explore, rubric, plan gate |
| `references/implement-phase.md` | entering Implement (entry gate, delegation, completion gate) |
| `references/verify-phase.md` | entering Verify; human review summary |
| `references/wrap-up.md` | confirmed locally -> lessons, ADRs, changelog, archive |
| `references/submit-phase.md` | commit, Draft MR, tracker status |
| `references/roles.md` | filling the explorer, implementer, or reviewer role |
| `references/knowledge.md` | writing or retrieving project memory |
| `references/user-profile.md` | updating the user profile (path in user global `AGENTS.md`/`CLAUDE.md`) |
| `references/handoff-notes.md` | session ends with the task unfinished |

## Project overrides

Optional project declarations and overrides may live in `AGENTS.md`, `CLAUDE.md`,
`.agent/AGENTS.md`, or `.claude/CLAUDE.md` (omit if defaults suffice). Policy
deviations belong under the exact heading `## Overrides of task-workflow`:

- project-memory admission thresholds (`references/knowledge.md`) - never user-profile
  rules (`references/user-profile.md`);
- delegation preferences: subagents allowed, or stricter gates (e.g. human plan
  approval even on `L1`);
- stricter task-entry or publication defaults.

Protected invariants overrides cannot silently bypass: zero-guessing on ambiguous
requirements, `L2`/`L3` human plan approval, the `L4` escalation gate (hand back to
human to abandon, reduce to `L1`–`L3`, or split - never enter Implement directly as
`L4`), the Implement entry gate (clean tree, dedicated task branch, finalized plan;
non-VCS confirmation), the `implementer` completion gate on configured checks, human
local confirmation before Wrap-up/Submit, role write contracts in `references/roles.md`,
honest degraded and `untested` labels, and the host's permission model. An override
that conflicts with a protected rule is unresolved: ask the human.

## Session end

If a session ends with the task unfinished (before Wrap-up/Submit), write `## handoff
notes` per `references/handoff-notes.md`.

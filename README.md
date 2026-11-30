# Task-Based Agent Coding Workflow

A reusable, agent-agnostic workflow for AI-assisted coding. Starting from a single
prompt (`"start task <id>"` / `"开始做 XXX 任务"`), it extracts task context, aligns the
local Git baseline, evaluates engineering complexity (`L1`–`L4`), dispatches isolated
roles aligned with project coding standards, verifies outcomes through fast engineering
channels and parallel multi-angle review, and runs a post-confirmation Wrap-up & Submit
closeout - all delivered as a single portable skill.

## What's inside

```
skills/task-workflow/
├── SKILL.md          # entry point: phase state machine, complexity governance, preflight
├── references/       # phase and role detail, loaded on demand
│   ├── roles.md               # explorer / implementer / reviewer briefs (3 review lenses)
│   ├── prepare-phase.md
│   ├── plan-phase.md
│   ├── execute-phase.md
│   ├── verify-phase.md
│   ├── wrap-up.md
│   ├── submit-phase.md
│   ├── handoff-notes.md
│   ├── knowledge.md           # project memory store maintenance
│   └── user-profile.md        # user profile maintenance
└── assets/           # project scaffolding templates (copied into a project)
    ├── AGENTS.md
    ├── kanban.md
    ├── plan.md
    ├── journal.md
    ├── review.md
    ├── MEMORY.md
    └── completed-index.md

locales/zh/           # Chinese variant, mirroring skills/task-workflow/
```

## The lifecycle

Human intervention is minimized to high-value decision points: requirement ambiguity,
`L2`/`L3` plan refinement, `L4` architectural steering (where the human decides
architecture and the agent drafts the plan & breakdown), and local confirmation before
Wrap-up & Submit.

```mermaid
flowchart TD
    START{"New or resumed task?"}
    START -->|New| PREPARE["Prepare: intake (external tracker -> kanban.md), align local base branch (git pull --ff-only), set up WIP & task dir"]
    START -->|Resume| RESUME["Take fresh local snapshot; re-enter phase in journal.md"]
    PREPARE --> CLARIFY{"Requirements clear?"}
    CLARIFY -->|Ambiguous| ASK["Clarify: ask human structured questions with recommendations"]
    ASK --> CLARIFY
    CLARIFY -->|Clear| EXPLORE["Explore code, coding standards & fast checks; rate Complexity (L1-L4)"]
    EXPLORE -->|L4 Extreme| ARCH["Human decides architecture & steers direction; coordinator drafts plan.md & breakdown"]
    EXPLORE -->|L1 Low| AUTO_PLAN["Draft plan.md -> consistency check -> auto-finalize"]
    EXPLORE -->|L2 Medium / L3 High| HUMAN_PLAN["Draft plan.md (+ L3 risk critique) -> iterate with human until final"]
    ARCH --> HUMAN_PLAN
    AUTO_PLAN --> PREFLIGHT["Preflight: clean tree & cut task branch"]
    HUMAN_PLAN --> PREFLIGHT
    PREFLIGHT --> EXECUTE["Execute: align with coding standards + run fast checks (build/test/lint/prettier)"]
    EXECUTE --> VERIFY["Verify: fast & declared checks + parallel 3-lens independent review"]
    VERIFY -->|Fixable issue or gap| REWORK["Re-enter earliest phase needing revision (Execute or Plan)"]
    VERIFY -->|Pass| CONFIRM{"Human confirms locally?"}
    CONFIRM -->|Needs adjustment| REWORK
    CONFIRM -->|Approved| WRAPUP["Wrap-up: distill project-local lessons & ADR, update CHANGELOG.md"]
    WRAPUP --> SUBMIT["Submit: commit, push & Draft MR, sync status WIP -> In Review (or local-only commit)"]
    SUBMIT --> ARCHIVE["Archive to completed/ once MR merges (or immediately on local closeout)"]
```

| Stage | What happens | Artifact |
|---|---|---|
| **Prepare** | Read task context (prompt -> external tracker like Jira/Feishu/Linear -> `.agent/kanban.md` fallback), align local mainline via `git pull --ff-only` (warning if dirty/diverged so human and agent read the same code), and create `WIP` board entry + task dir automatically. | `.agent/tasks/{task}/` + `journal.md` |
| **Plan** | Clarify missing decisions without guessing, explore code + coding standards + fast check scripts automatically, score **Complexity (`L1`–`L4`)** across five SE metrics, auto-finalize `L1`, polish `L2`/`L3` with the human, or let the human steer architecture on `L4` while the coordinator drafts `plan.md` & task breakdown. | `plan.md` |
| **Execute** | Pass Preflight (checkout dedicated task branch), implement `T1..Tn` aligned with project coding standards & existing helpers, and run fast verification channels (`build`/`typecheck`, `test`, `lint`, `format`/`prettier`) before handing off. | code + `journal.md` |
| **Verify** | Run fast + declared engineering checks and multi-angle independent `reviewer` verification (`L2`+ dispatches **3 parallel subagents**: *Intent & Correctness*, *Reuse/Simplicity/Coding Standards*, *Efficiency*, inspired by `/simplify`), fixing actionable issues in Execute before handing a clean summary + Wrap-up preview to the human. | `review.md` |
| **Wrap-up** | Dedicated closeout turn right after human local confirmation: distill reusable lessons into `.agent/memory/`, write approved in-repo ADRs (and optional user profile updates), and update `CHANGELOG.md`. | memory case + ADR + `CHANGELOG.md` |
| **Submit** | Commit verified changes + closeout docs, push and open a **Draft MR** (or hold locally), and transition status `WIP`/`In Progress` -> `In Review` in `kanban.md` and the external tracker. | Draft MR + board/tracker status |

## Complexity spec & role delegation

Complexity is converged into a single **`L1`–`L4`** rating after reading the codebase,
evaluated across five software-engineering dimensions:
1. **Structural Dispersion** (file/module hops & AST scope)
2. **Dependency Coupling ($C_a$ / $C_e$)** (fan-in callers affected, shared contracts, external systems)
3. **Blast Radius & Reversibility** (*Two-Way Door* vs. *One-Way Door*: auth, public contract compatibility, data/schema migrations, hard rollback — any One-Way Door floors at `L3` minimum)
4. **Cynefin Determinism** (*Clear* vs. *Complicated* vs. *Complex* concurrency/state sync)
5. **Verification Oracle Readiness** (existing deterministic regression vs. new harness vs. missing oracle)

The coordinator is the main agent and sole human interface, delegating to modular role
briefs (`explorer`, `implementer`, `reviewer` in `references/roles.md`, extensible for
future tracks such as QA):

| Level | Explore | Plan gate | Execute | Verify (`reviewer`) |
|---|---|---|---|---|
| **`L1` (Low)** | Direct read (`explorer` if wider) | Auto-finalize | Coordinator or `implementer` (standards + fast checks) | Fast/declared checks + 1 isolated `reviewer` (all 3 lenses; degraded self-review only for trivial docs/typos) |
| **`L2` (Medium)** | Isolated `explorer` | Human approval | Isolated `implementer` (standards + fast checks) | Fast/declared checks + **3 parallel isolated `reviewer` subagents** |
| **`L3` (High)** | Isolated `explorer` + spec/risk critique | Multi-round human approval | Isolated `implementer` (wave-sharded if needed) | Fast/declared checks + **3 parallel isolated `reviewer` subagents** |
| **`L4` (Extreme)** | Isolated `explorer` | Human steers architecture; coordinator drafts `plan.md` & breakdown | Isolated `implementer` (per approved breakdown) | Fast/declared checks + **3 parallel isolated `reviewer` subagents** |

## Quick start

### Adopt in a new project

```bash
cp skills/task-workflow/assets/* .agent/
# Edit .agent/AGENTS.md - fill in project name, task source, baseline branch, coding standards, checks, and conventions
```

### Install the skill for agent discovery

```bash
node scripts/install.mjs --dry-run   # show what would happen
node scripts/install.mjs             # install or refresh, and retire superseded copies
node scripts/install.mjs --check     # verify: one copy, no drift
```

The single install path is `~/.agents/skills/task-workflow/`. It is the
vendor-neutral Agent Skills location, so agents across tools discover it consistently.

**Install it once, from one path.** `--check` fails if a duplicate copy or broken
internal reference exists. Memory maintenance, the user profile, handoff notes, and
wrap-up live under `references/` inside `task-workflow`; do not install them as
separate skills.

## Dependencies

| Tool or skill | Used for | When needed |
|---|---|---|
| `git` | Check workspace status, align mainline via `git pull --ff-only`, cut task branches, commit, and push. | Git projects only. |
| Project build/test/lint/format tools | Fast local verification channels (`build`, `typecheck`, `test`, `lint`, `prettier`, etc.) in Execute and Verify. | When configured in the target repository. |
| `glab` / `gh` / host PR tools | Open Draft merge/pull requests. | Remote MR publication only (Track B). |
| External tracker MCP / CLI | Read task background and transition `In Progress -> In Review`. | Optional; falls back automatically to `.agent/kanban.md`. |
| `ls`, `grep`, `rg` | Search code, coding standards, and archive references. | Shell examples; equivalent host tools work. |
| `node` (Node.js) | Run `scripts/install.mjs`. | Installer only, not needed at skill runtime. |
| `grill-me`, `grilling` | Guide interactive clarification, in that preference order. | Optional; falls back to built-in structured clarification rounds. |
| `caveman` | Concise prose style for internal task and memory records. | Optional; falls back to project writing style. |

## Agent-agnostic design

- **Portable contracts.** Capabilities and artifact schemas are specified in plain
  Markdown; host tools provide subagent isolation and external tracker connectivity.
- **Roles are briefs, not vendor lock-in.** Role contracts load into any host's
  subagent mechanism, with explicit `degraded` labeling when isolation is unavailable.
- **Project-local persistence.** Task artifacts, memory cases, and ADRs live inside the
  repository under project-declared conventions.

## Language

English is the default (`skills/task-workflow/`). A mirrored Chinese variant lives in
`locales/zh/skills/task-workflow/`.

## License

MIT - see [`LICENSE`](LICENSE).

Changes are recorded in [`CHANGELOG.md`](CHANGELOG.md).

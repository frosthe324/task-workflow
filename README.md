# Task-Based Agent Coding Workflow

A reusable, agent-agnostic workflow for AI-assisted coding. Starting from a single
prompt (`"start task <id>"` / `"开始做 XXX 任务"`), it extracts task context, aligns the
local Git baseline, evaluates engineering complexity (`L1`–`L4`), dispatches isolated
roles aligned with project coding standards, verifies outcomes through fast engineering
channels and independent multi-angle review, and runs a post-confirmation Wrap-up & Submit
closeout - all delivered as a single portable skill.

## What's inside

```
skills/task-workflow/
├── SKILL.md          # entry point: phase state machine & complexity governance
├── references/       # phase and role detail, loaded on demand
│   ├── roles.md               # explorer / implementer / reviewer briefs (3 review lenses)
│   ├── prepare-phase.md
│   ├── plan-phase.md
│   ├── implement-phase.md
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
    START -->|New| PREPARE["Prepare: intake -> align local base (git pull --ff-only) -> WIP & task dir"]
    START -->|Resume| RESUME["Fresh local snapshot; re-enter phase in journal.md"]
    PREPARE --> CLARIFY{"Requirements clear?"}
    CLARIFY -->|Ambiguous| ASK["Clarify: structured questions with recommendations"]
    ASK --> CLARIFY
    CLARIFY -->|Clear| EXPLORE["Explore code, standards & fast checks; rate L1-L4"]
    EXPLORE -->|L4 Extreme| ARCH["Human decides architecture; coordinator drafts plan.md & breakdown"]
    EXPLORE -->|L1 Low| AUTO_PLAN["Draft plan.md -> consistency check -> auto-finalize"]
    EXPLORE -->|L2 Medium / L3 High| HUMAN_PLAN["Draft plan.md (+ L3 risk critique) -> iterate with human until final"]
    ARCH --> HUMAN_PLAN
    AUTO_PLAN --> IMPLEMENT["Implement: entry gate (clean tree & task branch) -> standards-aligned code -> hard completion gate (format/lint/build/test)"]
    HUMAN_PLAN --> IMPLEMENT
    IMPLEMENT --> VERIFY["Verify: checks + isolated reviewer sharing same standards (L1/L2: 1 reviewer, 3 lenses; L3/L4: 3 parallel lenses)"]
    VERIFY -->|Fixable issue or gap| REWORK["Re-enter earliest phase needing revision (Implement or Plan)"]
    VERIFY -->|Pass| CONFIRM{"Human confirms locally?"}
    CONFIRM -->|Needs adjustment| REWORK
    CONFIRM -->|Approved| WRAPUP["Wrap-up: experience-vs-burden triage -> lessons & ADR, CHANGELOG.md"]
    WRAPUP --> SUBMIT["Submit: commit, Draft MR, status WIP -> In Review (or local-only)"]
    SUBMIT --> ARCHIVE["Archive to completed/ once MR merges (or on local closeout)"]
```

| Stage | What happens | Artifact |
|---|---|---|
| **Prepare** | Read task context (prompt -> external tracker -> `.agent/kanban.md` fallback), align local mainline via `git pull --ff-only` (warn if dirty/diverged), and create the `WIP` board entry + task dir automatically. | `.agent/tasks/{task}/` + `journal.md` |
| **Plan** | Clarify without guessing, explore code, resolve layered coding standards by touched language (project-local -> declared external/shared source -> community fallback) & fast checks, score **Complexity (`L1`–`L4`)** across five SE metrics, auto-finalize `L1`, polish `L2`/`L3` with the human, or let the human steer architecture on `L4` while the coordinator drafts `plan.md` & breakdown. | `plan.md` |
| **Implement** | Pass the entry gate (clean tree, dedicated task branch, finalized plan; non-VCS confirm), implement `T1..Tn` aligned with the coordinator-distributed coding standards & existing helpers, and pass the hard completion gate (`format`/`prettier`, `lint`, `build`/`typecheck`, `test`) before handing off. | code + `journal.md` |
| **Verify** | Run fast + declared checks and independent multi-angle `reviewer` verification sharing the same coding-standards list (`L1`/`L2`: **1 isolated reviewer covering all 3 lenses**; `L3`/`L4`: **3 parallel subagents**, one lens each - *Intent & Correctness*, *Reuse/Simplicity/Coding Standards*, *Efficiency*), fixing actionable issues in Implement before handing a clean summary + Wrap-up preview to the human. | `review.md` |
| **Wrap-up** | Closeout turn right after local confirmation: distill reusable lessons into `.agent/memory/`, write approved ADRs (and optional user-profile updates), update `CHANGELOG.md`. Each candidate passes an **experience vs. burden** check first - clear keeps are proposed, clear drops are silent, borderline items surface in the Wrap-up preview as a "Borderline - human call" note inside the same confirmation turn. | memory case + ADR + `CHANGELOG.md` |
| **Submit** | Commit verified changes + closeout docs, push and open a **Draft MR** (or hold locally), and transition `WIP`/`In Progress` -> `In Review` in `kanban.md` and the external tracker. | Draft MR + board/tracker status |

## Complexity spec & role delegation

Complexity is converged into a single **`L1`–`L4`** rating after reading the codebase,
across five engineering dimensions:
1. **Structural Dispersion** (file/module hops & AST scope)
2. **Dependency Coupling ($C_a$ / $C_e$)** (fan-in callers, shared contracts, external systems)
3. **Blast Radius & Reversibility** (*Two-Way* vs. *One-Way Door*: auth, contract compatibility, migrations, hard rollback - any One-Way Door floors at `L3` minimum)
4. **Cynefin Determinism** (*Clear* vs. *Complicated* vs. *Complex* concurrency/state sync)
5. **Verification Oracle Readiness** (existing deterministic regression vs. new harness vs. none)

The coordinator is the main agent and sole human interface, delegating to modular role
briefs (`explorer`, `implementer`, `reviewer` in `references/roles.md`):

| Level | Explore | Plan gate | Implement | Verify (checks + `reviewer`) |
|---|---|---|---|---|
| **`L1` (Low)** | Direct read (`explorer` if wider) | Auto-finalize | Coordinator or `implementer` (standards + fast checks) | Fast/declared checks + 1 isolated `reviewer` covering all 3 lenses (degraded `no independent reviewer` only for trivial docs/typos) |
| **`L2` (Medium)** | Isolated `explorer` | Human approval | Isolated `implementer` (standards + fast checks) | Fast/declared checks + **1 isolated `reviewer` covering all 3 lenses** (Intent / Reuse & Standards / Efficiency) |
| **`L3` (High)** | Isolated `explorer` + spec/risk critique | Multi-round human approval | Isolated `implementer` (wave-sharded if needed) | Fast/declared checks + **3 parallel isolated `reviewer` subagents**, one lens each |
| **`L4` (Extreme)** | Isolated `explorer` | Human steers architecture; coordinator drafts `plan.md` & breakdown | Isolated `implementer` (per approved breakdown) | Fast/declared checks + **3 parallel isolated `reviewer` subagents**, one lens each |

Parallel review lenses are reserved for `L3`/`L4`; `L1`/`L2` use a single isolated
reviewer so small changes do not pay a three-context coordination cost.

## Quick start

### Install the skill for agent discovery

Install via the [Agent Skills CLI](https://skills.sh/) (`npx skills`), which places
a single canonical copy under `~/.agents/skills/task-workflow/` (or `.agents/skills/`
per project) and links it to your selected agent harnesses (Claude Code, Codex,
OpenCode, Kilo Code, pi, etc.):

```bash
# Install globally from the repository Git URL (HTTPS or SSH)
npx skills add <repo-git-url> -g

# Or install from a local clone
npx skills add ./path/to/task-workflow -g

# Optional: target specific harnesses, or copy instead of symlink (e.g. Windows without Developer Mode)
npx skills add <repo-git-url> -g -a claude-code codex opencode kilo pi
npx skills add <repo-git-url> -g --copy

# Update or remove later
npx skills update task-workflow -g
npx skills remove task-workflow -g
```

**Keep one authoritative install.** Memory maintenance, the user profile, handoff
notes, and wrap-up live under `references/` inside `task-workflow`; do not install
them as separate skills, and avoid manual duplicate copies across multiple harness
skill directories.

### Adopt in a new project

```bash
mkdir -p .agent
cp ~/.agents/skills/task-workflow/assets/* .agent/   # or from skills/task-workflow/assets/ in this repo
# Edit .agent/AGENTS.md - fill in project name, task source, baseline branch, coding standards, checks, and conventions
```

### Validate this repository (maintainers)

```bash
node scripts/check.mjs   # verifies SKILL.md frontmatter, internal citations, and locale parity
```

## Dependencies

| Tool or skill | Used for | When needed |
|---|---|---|
| `git` | Workspace status, mainline alignment (`git pull --ff-only`), task branches, commit, push. | Git projects only. |
| Project build/test/lint/format tools | Fast local channels (`build`, `typecheck`, `test`, `lint`, `prettier`) in Implement and Verify. | When configured in the target repo. |
| `glab` / `gh` / host PR tools | Open Draft merge/pull requests. | Remote MR publication only (Track B). |
| External tracker MCP / CLI | Read task background; transition `In Progress -> In Review`. | Optional; falls back to `.agent/kanban.md`. |
| `ls`, `grep`, `rg` | Search code, standards, and archive references. | Shell examples; equivalent host tools work. |
| `node` (Node.js) | Run `npx skills` (install/update) and `scripts/check.mjs` (repo self-check). | Install & repo maintenance only, not needed at skill runtime. |
| `grill-me`, `grilling` | Interactive clarification, in that preference order. | Optional; falls back to built-in clarification rounds. |
| `caveman` | Concise prose for internal task and memory records. | Optional; falls back to project style. |

## Agent-agnostic design

- **Portable contracts.** Capabilities and artifact schemas are plain Markdown; host
  tools provide subagent isolation and tracker connectivity.
- **Roles are briefs, not vendor lock-in.** They load into any host's subagent
  mechanism, with explicit `degraded` labeling when isolation is unavailable.
- **Project-local persistence.** Task artifacts, memory cases, and ADRs live in the repo
  under project-declared conventions.

## Language

English is the default (`skills/task-workflow/`). A mirrored Chinese variant lives in
`locales/zh/skills/task-workflow/`.

## License

MIT - see [`LICENSE`](LICENSE).

Changes are recorded in [`CHANGELOG.md`](CHANGELOG.md).

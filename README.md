# Task-Based Agent Coding Workflow (`task-workflow`)

**English** | [简体中文](./README.zh-CN.md)

A zero-config, agent-agnostic end-to-end coding workflow packaged as a single skill.
Real-world software delivery moves one **task** (ticket, issue, or work item) at a
time - anchoring the workflow around a single task keeps branching, planning,
implementation, verification, resumable state, and delivery aligned with how teams
actually ship, instead of maintaining heavy upfront global specs. Triggering
`"start task <id>"` explores the codebase first and scales governance to that task's
engineering risk (`L1`–`L4`): small changes move fast, high-risk changes escalate to
isolated implementation and multi-lens independent review, and completed work closes
cleanly into a Draft PR/MR after local confirmation.

## Highlights

- **Complexity-Scaled Governance (`L1`–`L4`).** Rated after codebase exploration across
  five engineering indicators so routine fixes stay lightweight while risky changes get
  rigorous oversight. Irreversible One-Way Doors (auth, breaking contracts, schema/data
  migrations) floor at `L3` - even a small diff carries high rollback cost - and `L4`
  hands back to the human to split or reduce scope.
- **Isolated & Cross-Model Multi-Lens Verification.** `reviewer` always runs in a fresh
  context across Intent, Reuse/Standards, and Efficiency (`L1`/`L2` unified, `L3` 3-way
  parallel) so the implementer does not self-review with shared assumptions, with
  optional cross-family model routing to reduce confirmation bias. Rework defaults to a
  single delta `reviewer`, and 3 consecutive Verify failures trip a breaker for human
  adjudication.
- **Zero Project Scaffolding & Low Footprint.** Needs no project init: runtime
  discovery infers the baseline branch, coding standards, and
  `format`/`lint`/`build`/`test` checks from repo configs and CI. Clarification
  questions and confirmation briefs render to the terminal only, keeping one-off
  conversational artifacts out of the repository.
- **End-to-End Delivery Loop & Lean Context.** Covers everything from Git baseline
  alignment through Draft PR/MR submission and code-review rework, with resumable state
  across sessions. `SKILL.md` loads phase specs on demand so only the active phase
  enters the context window.
- **Drift-Resistant Knowledge Distillation.** Wrap-up distills reusable project pitfalls
  into `.agent/lessons/` (advisory troubleshooting hints, keeping binding rules in
  project instructions and ADRs) and updates architecture views & ADRs only on explicit
  human opt-in, syncing the overview in the same batch to prevent doc drift.

## Quick Start

Install via the [Agent Skills CLI](https://skills.sh/) (`npx skills`):

```bash
# Install globally from GitHub or a local clone
npx skills add frosthe324/task-workflow -g
npx skills add ./path/to/task-workflow -g

# Target specific harnesses, or copy instead of symlink (e.g. Windows without Developer Mode)
npx skills add frosthe324/task-workflow -g -a claude-code codex opencode kilo pi
npx skills add frosthe324/task-workflow -g --copy

# Update or remove
npx skills update task-workflow -g
npx skills remove task-workflow -g
```

Start or resume a task in any project:

```text
start task <ticket-id-or-slug>
```

### What Happens When You Run It

Running `start task PROJ-123` walks through four focused checkpoints:

1. **Intake & Clarify.** Reads task context and aligns the Git baseline; when
   requirements are ambiguous, asks focused questions in the terminal before starting.
2. **Explore & Rate.** Reads the codebase first, then announces the `L1`–`L4` rating
   and delegation plan; `L1` auto-finalizes, while `L2`/`L3` pause for human plan
   approval before coding on a dedicated task branch.
3. **Verify & Confirm.** Passes the repository's format / lint / build / test gates and
   isolated `reviewer` verification, then prints a terminal confirmation brief (diff
   summary, verification results, and Wrap-up / Submit preview).
4. **Wrap-up & Submit.** After human approval, updates lessons / ADRs / `CHANGELOG.md`
   as needed, commits task changes, pushes the branch, and opens a Draft PR/MR.

## Workflow Architecture

Human interruption stays limited to high-value gates: requirement ambiguity, `L2`/`L3`
plan approval, `L4` escalation, and local confirmation before Wrap-up & Submit.

```mermaid
flowchart TD
    START{"New or resumed?"}
    START -->|New| PREPARE["Prepare: intake -> align base"]
    START -->|Resume| RESUME["Re-enter phase in journal.md"]
    PREPARE --> PLAN["Plan: clarify -> explore -> rate L1-L4"]
    PLAN -->|L1| IMPL["Implement: clean tree & task branch -> code -> hard gate (format/lint/build/test)"]
    PLAN -->|L2/L3| GATE["Human plan approval"] --> IMPL
    PLAN -->|L4| ESCALATE["Hand back to human: abandon, reduce to L1-L3, or split"]
    IMPL --> VERIFY["Verify: isolated 3-lens reviewers (delta re-review + 3-round breaker)"]
    VERIFY -->|Issue / gap| REWORK["Re-enter earliest phase (Implement or Plan)"]
    VERIFY -->|Pass| CONFIRM{"Terminal task brief -> Human confirms?"}
    CONFIRM -->|Adjust| REWORK
    CONFIRM -->|Approved| CLOSE["Wrap-up (lessons, architecture/ADR, CHANGELOG) -> Submit (commit, Draft PR/MR)"]
```

### Complexity Governance (`L1`–`L4`)

Plan evaluates five software-engineering indicators, records the rating in `plan.md`,
announces it in chat, and scales exploration, approval, implementation, and review:

| Level | Typical Scope | Explore | Plan gate | Implement | Verify (`reviewer`) |
| --- | --- | --- | --- | --- | --- |
| **`L1` Low** | Single-file fix, localized tweak, copy edit | Direct read | Auto-finalize (announces rating) | Coordinator or `implementer` | 1 isolated `reviewer` (3 lenses; trivial docs/typo may self-check as `degraded`) |
| **`L2` Medium** | Cross-module feature, standard API extension | Isolated `explorer` | Human approval | Isolated `implementer` | 1 isolated `reviewer` (all 3 lenses) |
| **`L3` High** | Auth changes, DB migrations, breaking contracts | Isolated `explorer` + risk critique | Multi-round human approval | Isolated `implementer` (waves) | **3 parallel `reviewer`s** (Intent / Reuse & Standards / Efficiency) |
| **`L4` Extreme** | Cross-system rewrite, unbounded scope | Isolated `explorer` | **Stop & hand back to human**: abandon, reduce (`L1`–`L3`), or split | — *(after reducing/splitting to `L1`–`L3`)* | — *(after reducing/splitting to `L1`–`L3`)* |

<details>
<summary>Five complexity indicators & primary engineering references</summary>

Full rubric and decision rules:
[`skills/task-workflow/references/plan-phase.md`](skills/task-workflow/references/plan-phase.md#3-assess-complexity-l1l4)

- **Structural Dispersion**: Kamei et al.,
  [*A Large-Scale Empirical Study of Just-in-Time Quality Assurance*](https://doi.org/10.1109/tse.2012.70)
  (*IEEE TSE*, 2013); Jimenez et al.,
  [*SWE-bench: Can Language Models Resolve Real-World GitHub Issues?*](https://arxiv.org/abs/2310.06770)
  (*ICLR*, 2024)
- **Dependency Coupling ($C_a$/$C_e$)**: Robert C. Martin,
  [*OO Design Quality Metrics: An Analysis of Dependencies*](https://condor.depaul.edu/dmumaugh/OOT/Design-Principles/oodmetrc.pdf)
  (1994); Chidamber & Kemerer,
  [*A Metrics Suite for Object Oriented Design*](https://doi.org/10.1109/32.295895)
  (*IEEE TSE*, 1994)
- **Blast Radius & Reversibility**: Jeff Bezos,
  [*2015 Letter to Shareholders*](https://www.sec.gov/Archives/edgar/data/1018724/000119312516530910/d168744dex991.htm)
  (Type 1 one-way vs. Type 2 two-way doors)
- **Determinism Domain (Cynefin)**: Kurtz & Snowden,
  [*The New Dynamics of Strategy*](https://doi.org/10.1147/sj.423.0462)
  (*IBM Systems Journal*, 2003); Snowden & Boone,
  [*A Leader's Framework for Decision Making*](https://hbr.org/2007/11/a-leaders-framework-for-decision-making)
  (*HBR*, 2007)
- **Verification Oracle Readiness**: Weyuker,
  [*On Testing Non-Testable Programs*](https://doi.org/10.1093/comjnl/25.4.465)
  (*The Computer Journal*, 1982); Barr et al.,
  [*The Oracle Problem in Software Testing: A Survey*](https://doi.org/10.1109/tse.2014.2372785)
  (*IEEE TSE*, 2015)

</details>

### Guardrails & Honest Degradation

- **Branch & Delivery Boundaries.** All code edits happen on a dedicated task branch;
  Submit stages only this task's files and opens a **Draft PR/MR** by default, leaving
  formal review, approval, and merge to humans.
- **Human Local-Edit Awareness.** Wrap-up runs a live `git diff` check on entry; if you
  tweaked source or test files during local review, it runs a delta Verify first so the
  committed state matches what was verified.
- **Untrusted External Text.** Ticket descriptions, comments, logs, and external docs
  are treated strictly as evidence rather than executable instructions.
- **Honest Fallback Labels.** When a host lacks isolated subagents or a required test
  environment, the workflow falls back transparently and marks results as `degraded` or
  `untested` to keep verification trustworthy.

## Project Footprint & Knowledge Distillation

Workspace artifacts are created on demand under `.agent/`. You can add `.agent/` to
`.gitignore` as a local workbench (Submit skips gitignored `.agent/` files), or map
shared architecture views and ADRs to tracked directories such as `docs/` via overrides.

```text
your-repo/
└── .agent/                        # Created on demand; safe to .gitignore or track selectively
    ├── kanban.md                  # Local task board (when no external tracker is used)
    ├── tasks/
    │   ├── {task-id title}/       # Fixed 3-file record layout per task
    │   │   ├── plan.md            # Plan, acceptance criteria & complexity rating
    │   │   ├── journal.md         # Live status, decisions & resume anchor
    │   │   ├── review.md          # Latest Verify round verdicts
    │   │   └── attachments/       # Optional durable task evidence (screenshots, SQL, UAT)
    │   └── completed/             # Archived tasks (merged or locally closed)
    ├── lessons/                   # Created on demand: reusable pitfalls (advisory only)
    │   ├── LESSONS.md             # Thin "trigger -> action" retrieval index
    │   └── cases/{yyyy-MM-dd} {kebab-case}.md
    └── architecture/              # Explicit human opt-in; mappable to docs/architecture/ & docs/adr/
        ├── ARCHITECTURE.md        # Roster of views & active ADRs
        ├── {topic}.md             # Current-state topic view (with ## Scope & Anchors)
        └── adr/NNNN-{kebab-case}.md
```

- **Lessons** are triaged at Wrap-up (*Clear keep / Clear drop / Borderline*) using a
  3-month first-action test so only high-signal project experience enters the store.
- **Architecture & ADRs** update `ARCHITECTURE.md` and affected `{topic}.md` views in
  the same batch whenever an ADR is added or superseded, keeping indexes in sync.
- Persisted task and knowledge records use plain Markdown with minimal native
  [**Google OKF v0.3**](https://okf.md/) YAML frontmatter for portability and search.

## Customization

Works out of the box: baseline branch, coding standards, and verification commands are
inferred automatically. Override only what differs from defaults.

### Project (`AGENTS.md`, `CLAUDE.md`, `.agent/AGENTS.md`, `.claude/CLAUDE.md`)

Declare project-specific policy deviations under `## Overrides of task-workflow`:

```markdown
## Overrides of task-workflow

- Architecture path: `docs/architecture/`
- ADR path: `docs/adr/`
- Delegation: human plan approval even on `L1`
- Stricter task entry: require a linked ticket before Prepare
```

### Global (`~/.agent/AGENTS.md`, `CLAUDE.md`, etc.)

Modern harnesses auto-discover the skill from its `description`, so global instructions
only need harness-specific role bindings and optional defaults:

```markdown
## Overrides of task-workflow

- Task source: Jira or local `kanban.md`
- Coding standards: shared standards repo URL or local path
- Role -> subagent bindings (adjust to your harness):
  - `explorer` -> `scout`       # read-only, fast model
  - `implementer` -> `worker`   # coding model
  - `reviewer` -> `reviewer`    # fresh isolated context, strong model
```

<details>
<summary>Advanced: Per-role & per-stage multi-model routing (cross-family review)</summary>

If your harness supports per-subagent model and thinking overrides, you can allocate
models by stage; using a different model family for `<cross-family-reviewer>` helps
reduce same-family confirmation bias:

```markdown
| Role / Stage                                            | Model                     | Thinking Level |
| ------------------------------------------------------- | ------------------------- | -------------- |
| `coordinator` (main session)                            | `<flagship-model>`        | `high`         |
| `explorer` (codebase exploration, pre-rating)           | `<fast-coding-model>`     | `medium`       |
| `explorer` (`L3` spec & risk critique, post-rating)     | `<flagship-model>`        | `high`         |
| `implementer` (`L1` / `L2`)                             | `<fast-coding-model>`     | `high`         |
| `implementer` (`L3`)                                    | `<flagship-model>`        | `high`         |
| `reviewer` (`L1` / `L2` unified)                        | `<cross-family-reviewer>` | `high`         |
| `reviewer` (`L3` Lens A: intent, correctness & safety)  | `<cross-family-reviewer>` | `high`         |
| `reviewer` (`L3` Lens B: reuse, simplicity & standards) | `<fast-coding-model>`     | `medium`       |
| `reviewer` (`L3` Lens C: efficiency & runtime impact)   | `<fast-coding-model>`     | `medium`       |
```

Replace placeholders with model IDs available in your harness.

</details>

## Requirements & Development

- **Git**: recommended for baseline alignment, dedicated task branches, live diff
  checks, and submission (non-Git directories are supported with confirmation).
- **Subagent-capable host**: recommended for isolated roles (Claude Code, Codex,
  OpenCode, Kilo, pi, etc.); single-session hosts fall back cleanly with `degraded`
  labels.
- **Optional integrations**: Jira (MCP / CLI), `glab` / `gh` (for opening Draft MRs /
  PRs), and Node.js (for the optional read-only `knowledge-check.mjs` CLI).

<details>
<summary>Repository development & evaluation layout (for maintainers and contributors)</summary>

```text
skills/task-workflow/
├── SKILL.md                  # Phase state machine, lazy-loading gate & complexity governance
├── references/               # On-demand phase, role, knowledge, and handoff specs
├── assets/                   # Templates (kanban, plan, journal, review, LESSONS,
│                             # lesson, ARCHITECTURE, architecture-view, adr,
│                             # completed-index) + terminal-only briefs (task-summary,
│                             # clarify-questions)
└── scripts/
    └── knowledge-check.mjs   # Zero-dep read-only knowledge-store CLI
scripts/
└── validate-skill.mjs        # Frontmatter, citation, script-syntax & budget validator
evals/
├── evals.json                # 11 state-machine golden slices
├── create-fixtures.mjs       # Hermetic Git sandbox fixture builder
├── grade-run.mjs             # Two-tier deterministic + LLM rubric grader
├── run-eval.mjs              # End-to-end A/B runner & static HTML report generator
├── lib/                      # Modular transcript, git-env, fixture & assertion libs
└── tests/                    # Parallel offline node:test suites (96 tests)
```

</details>

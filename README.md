# Task-Based Agent Coding Workflow (`task-workflow`)

**English** | [简体中文](./README.zh-CN.md)

A portable, agent-agnostic coding workflow packaged as a single skill. Trigger it with
`"start task <id>"` to align the Git baseline, rate engineering complexity (`L1`–`L4`),
delegate isolated roles aligned with repository coding standards, verify via fast checks
and multi-lens review, print a terminal confirmation brief, and close out through
Wrap-up and Submit.

## Highlights

- **Lazy Phase Loading.** `SKILL.md` acts as a lean router that loads only the required
  `references/` and `assets/` right before each phase.
- **Requirement Clarification.** When requirements are ambiguous, invokes a host
  clarification skill or falls back to the built-in terminal-only questioning template
  so work never starts on guesswork.
- **Task Complexity Governance (`L1`–`L4`).** Rated after codebase exploration across
  five software-engineering indicators; irreversible One-Way Doors floor at `L3`, and
  `L4` hands back to the human immediately.
- **3-Lens Isolated Verify + 3-Round Breaker.** Fresh-context reviews across Intent,
  Reuse/Standards, and Efficiency (`L1`/`L2` unified, `L3` 3-way parallel), with
  single-reviewer delta re-reviews on rework and an automatic breaker after 3
  consecutive Verify failures.
- **Knowledge Distillation.** Wrap-up triages findings into `.agent/lessons/`
  (zero-legislation troubleshooting hints) and opt-in `.agent/architecture/` (views +
  ADRs with same-batch projection), all using minimal
  [Google OKF v0.3](https://okf.md/) YAML frontmatter.

## Quick Start

Install via the [Agent Skills CLI](https://skills.sh/) (`npx skills`):

```bash
# Install globally from a Git URL or a local clone
npx skills add <repo-git-url> -g
npx skills add ./path/to/task-workflow -g

# Target specific harnesses, or copy instead of symlink (e.g. Windows without Developer Mode)
npx skills add <repo-git-url> -g -a claude-code codex opencode kilo pi
npx skills add <repo-git-url> -g --copy

# Update or remove
npx skills update task-workflow -g
npx skills remove task-workflow -g
```

Start or resume a task in any project:

```text
start task <ticket-id-or-slug>
```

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
    CONFIRM -->|Approved| CLOSE["Wrap-up (lessons, architecture/ADR, CHANGELOG) -> Submit (commit, Draft MR)"]
```

### Complexity Governance (`L1`–`L4`)

Plan evaluates five indicators - **Structural Dispersion**, **Coupling ($C_a$/$C_e$)**,
**Blast Radius & Reversibility**, **Cynefin Determinism**, and **Verification Oracle
Readiness** - records them in `plan.md`, announces the rating, and scales delegation:

| Level | Explore | Plan gate | Implement | Verify (`reviewer`) |
| --- | --- | --- | --- | --- |
| **`L1` Low** | Direct read | Auto-finalize (announces rating) | Coordinator or `implementer` | 1 isolated `reviewer` (3 lenses; trivial docs/typo may self-check as `degraded`) |
| **`L2` Medium** | Isolated `explorer` | Human approval | Isolated `implementer` | 1 isolated `reviewer` (all 3 lenses) |
| **`L3` High** | Isolated `explorer` + risk critique | Multi-round human approval | Isolated `implementer` (waves) | **3 parallel `reviewer`s** (Intent / Reuse & Standards / Efficiency) |
| **`L4` Extreme** | Isolated `explorer` | **Stop & hand back to human**: abandon, reduce (`L1`–`L3`), or split | — *(after reducing/splitting to `L1`–`L3`)* | — *(after reducing/splitting to `L1`–`L3`)* |

<details>
<summary>Complexity grading rubric & primary engineering references</summary>

- Full rubric and decision rules:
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

## Knowledge Architecture

Knowledge stores are created on demand with zero repository intrusion.

| Store | Layout | Authority & Creation Rule |
| --- | --- | --- |
| **Lessons** | `.agent/lessons/LESSONS.md` + `cases/{yyyy-MM-dd} {kebab-case}.md` | Triaged at Wrap-up via *Clear keep / Clear drop / Borderline*. |
| **Architecture & ADRs** | `.agent/architecture/ARCHITECTURE.md` + `{topic}.md` (`## Scope & Anchors`) + `adr/NNNN-*.md` | Durable views & ADRs. Created only on **explicit human opt-in**; mappable via overrides to a project-designated docs directory such as `docs/architecture/` and `docs/adr/`. |

All persisted task and knowledge records (`plan`, `journal`, `review`, `lesson`, `adr`,
`architecture`) carry minimal native [**Google OKF v0.3**](https://okf.md/) YAML
frontmatter.

## Customization

Works out of the box; override only what differs from defaults.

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

Or configure richer in-context model routing:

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

Replace placeholders with models available in your harness; using a different model
family for `<cross-family-reviewer>` helps avoid confirmation bias.

### Project (`AGENTS.md`, `CLAUDE.md`, `.agent/AGENTS.md`, `.claude/CLAUDE.md`)

Declare project-specific policy deviations under `## Overrides of task-workflow`:

```markdown
## Overrides of task-workflow

- Architecture path: `docs/architecture/`
- ADR path: `docs/adr/`
- Lessons admission thresholds: <...>
- Delegation: human plan approval even on `L1`
- Stricter task entry: require a linked ticket before Prepare
```

## Repository Layout

```text
skills/task-workflow/
├── SKILL.md                  # Phase state machine, Read Gate & complexity governance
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

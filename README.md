# Task-Based Agent Coding Workflow

A portable, agent-agnostic coding workflow delivered as a single skill. Triggered with
`"start task <id>"`, it aligns the local Git baseline, evaluates
engineering complexity (`L1`–`L4`), delegates isolated roles aligned with project
coding standards, verifies via fast checks + multi-angle review, prints a terminal
confirmation brief, and runs Wrap-up & Submit closeout.

## Install

Install via the [Agent Skills CLI](https://skills.sh/) (`npx skills`), which keeps one
canonical copy under `~/.agents/skills/task-workflow/` (or `.agents/skills/` per
project) and links it to your harnesses (Claude Code, Codex, OpenCode, Kilo Code, pi,
etc.):

```bash
# Install globally from Git URL or a local clone
npx skills add <repo-git-url> -g
npx skills add ./path/to/task-workflow -g

# Target specific harnesses, or copy instead of symlink (e.g. Windows without Developer Mode)
npx skills add <repo-git-url> -g -a claude-code codex opencode kilo pi
npx skills add <repo-git-url> -g --copy

# Update or remove
npx skills update task-workflow -g
npx skills remove task-workflow -g
```

- **Keep one authoritative install.** All phase references and templates live inside
  `task-workflow`; do not install sub-files as separate skills or duplicate copies
  across harness folders.
- **Language:** English is the default (`skills/task-workflow/`). A mirrored Chinese
  variant lives in `locales/zh/skills/task-workflow/`.

## Customization

Zero project setup is required: customize only what differs:

### Global (`~/.agent/AGENTS.md`, `CLAUDE.md`, etc.)

Modern harnesses auto-discover the skill from its `description`, so global instructions
only need harness-specific role bindings and optional defaults:

```markdown
## Overrides of task-workflow

- Task source: Jira
- Coding standards: <optional shared repo URL or local path>
- Role -> subagent bindings (adjust to your harness):
  - `explorer` -> `scout` (read-only, fast model)
  - `implementer` -> `worker` (coding model)
  - `reviewer` -> `reviewer` (fresh isolated context, strong model)
- User profile (optional): `~/.agent/user-profile.md`
```

## How it works

Human interruption stays limited to high-value gates: requirement ambiguity, `L2`/`L3`
plan sign-off, `L4` escalation (hand back to human to abandon, reduce complexity, or
split), and local confirmation before Wrap-up & Submit.

```mermaid
flowchart TD
    START{"New or resumed?"}
    START -->|New| PREPARE["Prepare: intake -> align base"]
    START -->|Resume| RESUME["Re-enter phase in journal.md"]
    PREPARE --> PLAN["Plan: clarify -> explore -> rate L1-L4"]
    PLAN -->|L1| IMPL["Implement: clean tree & task branch -> code -> hard gate (format/lint/build/test)"]
    PLAN -->|L2/L3| GATE["Human plan approval"] --> IMPL
    PLAN -->|L4| ESCALATE["Hand back to human: abandon, reduce to L1-L3, or split"]
    IMPL --> VERIFY["Verify: isolated reviewers"]
    VERIFY -->|Issue / gap| REWORK["Re-enter earliest phase (Implement or Plan)"]
    VERIFY -->|Pass| CONFIRM{"Terminal task brief -> Human confirms?"}
    CONFIRM -->|Adjust| REWORK
    CONFIRM -->|Approved| CLOSE["Wrap-up (memory, ADR, CHANGELOG) -> Submit (commit, Draft MR)"]
```

### Task complexity governance (`L1`–`L4`)

Plan scores five indicators - **Structural Dispersion**, **Coupling ($C_a$/$C_e$)**,
**Blast Radius & Reversibility** (any One-Way Door floors at `L3`), **Cynefin
Determinism**, and **Verification Oracle** - records them in `plan.md`, announces the
rating in chat, and delegates accordingly:

| Level | Explore | Plan gate | Implement | Verify (`reviewer`) |
|---|---|---|---|---|
| **`L1` Low** | Direct read | Auto-finalize (announces rating) | Coordinator or `implementer` | 1 isolated `reviewer` (3 lenses; trivial docs/typo may self-check as `degraded`) |
| **`L2` Medium** | Isolated `explorer` | Human approval | Isolated `implementer` | 1 isolated `reviewer` (all 3 lenses) |
| **`L3` High** | Isolated `explorer` + risk critique | Multi-round human approval | Isolated `implementer` (waves) | **3 parallel `reviewer`s** (Intent / Reuse & Standards / Efficiency) |
| **`L4` Extreme** | Isolated `explorer` | **Stop & hand back to human**: abandon, reduce complexity (`L1`–`L3`), or split into sub-tasks | — *(only after reducing/splitting to `L1`–`L3`)* | — *(only after reducing/splitting to `L1`–`L3`)* |

**Complexity grading references:**
- Full rubric & decision rules: [`skills/task-workflow/references/plan-phase.md`](skills/task-workflow/references/plan-phase.md#3-assess-complexity-l1l4) ([中文版](locales/zh/skills/task-workflow/references/plan-phase.md))
- Primary papers & sources behind the five indicators:
  - *Structural Dispersion*: Kamei et al., [*A Large-Scale Empirical Study of Just-in-Time Quality Assurance*](https://doi.org/10.1109/tse.2012.70) (*IEEE TSE*, 2013); Jimenez et al., [*SWE-bench: Can Language Models Resolve Real-World GitHub Issues?*](https://arxiv.org/abs/2310.06770) (*ICLR*, 2024)
  - *Dependency Coupling ($C_a$ / $C_e$)*: Robert C. Martin, [*OO Design Quality Metrics: An Analysis of Dependencies*](https://condor.depaul.edu/dmumaugh/OOT/Design-Principles/oodmetrc.pdf) (1994); Chidamber & Kemerer, [*A Metrics Suite for Object Oriented Design*](https://doi.org/10.1109/32.295895) (*IEEE TSE*, 1994)
  - *Blast Radius & Reversibility*: Jeff Bezos, [*2015 Letter to Shareholders*](https://www.sec.gov/Archives/edgar/data/1018724/000119312516530910/d168744dex991.htm) (Amazon SEC filing, Type 1 one-way vs. Type 2 two-way doors)
  - *Determinism Domain (Cynefin)*: Kurtz & Snowden, [*The New Dynamics of Strategy: Sense-making in a Complex and Complicated World*](https://doi.org/10.1147/sj.423.0462) (*IBM Systems Journal*, 2003); Snowden & Boone, [*A Leader's Framework for Decision Making*](https://hbr.org/2007/11/a-leaders-framework-for-decision-making) (*Harvard Business Review*, 2007)
  - *Verification Oracle Readiness*: Weyuker, [*On Testing Non-Testable Programs*](https://doi.org/10.1093/comjnl/25.4.465) (*The Computer Journal*, 1982); Barr et al., [*The Oracle Problem in Software Testing: A Survey*](https://doi.org/10.1109/tse.2014.2372785) (*IEEE TSE*, 2015)

### Repository layout

```text
skills/task-workflow/
├── SKILL.md          # phase state machine & complexity governance
├── references/       # on-demand phase, role, memory, and handoff specs
└── assets/           # templates: kanban, plan, journal, review, task-summary (terminal-only), MEMORY, completed-index

locales/zh/           # Chinese mirror of skills/task-workflow/
```



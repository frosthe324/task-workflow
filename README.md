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
```

### Project (`AGENTS.md`, `CLAUDE.md`, `.agent/AGENTS.md`, `.claude/CLAUDE.md`)

Project constraints, custom checks, and external coding-standard sources may live in
the repo-root `AGENTS.md` or `CLAUDE.md` (or `.agent/AGENTS.md` / `.claude/CLAUDE.md`);
policy deviations belong under the exact heading `## Overrides of task-workflow`. Omit
if defaults suffice:

```markdown
## Overrides of task-workflow

- Architecture path: `docs/architecture/`
- ADR path: `docs/adr/`
- Lessons admission thresholds: <...>
- Delegation: human plan approval even on `L1`
- Stricter task entry: require a linked ticket before Prepare
```

Precedence is **Project > Global > Defaults**, but only for overridable configuration
keys. Overrides cannot silently bypass the protected invariants in `SKILL.md` -
zero-guessing on ambiguous requirements, `L2`/`L3` human plan approval, the `L4`
escalation gate, the Implement entry and completion gates, human local confirmation
before Wrap-up/Submit, role write contracts, honest degraded and `untested` labels -
nor the host's permission model. A conflicting override is unresolved: ask the human.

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
    CONFIRM -->|Approved| CLOSE["Wrap-up (lessons, architecture/ADR, CHANGELOG) -> Submit (commit, Draft MR)"]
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
- Full rubric & decision rules: [`skills/task-workflow/references/plan-phase.md`](skills/task-workflow/references/plan-phase.md#3-assess-complexity-l1l4)
- Primary papers & sources behind the five indicators:
  - *Structural Dispersion*: Kamei et al., [*A Large-Scale Empirical Study of Just-in-Time Quality Assurance*](https://doi.org/10.1109/tse.2012.70) (*IEEE TSE*, 2013); Jimenez et al., [*SWE-bench: Can Language Models Resolve Real-World GitHub Issues?*](https://arxiv.org/abs/2310.06770) (*ICLR*, 2024)
  - *Dependency Coupling ($C_a$ / $C_e$)*: Robert C. Martin, [*OO Design Quality Metrics: An Analysis of Dependencies*](https://condor.depaul.edu/dmumaugh/OOT/Design-Principles/oodmetrc.pdf) (1994); Chidamber & Kemerer, [*A Metrics Suite for Object Oriented Design*](https://doi.org/10.1109/32.295895) (*IEEE TSE*, 1994)
  - *Blast Radius & Reversibility*: Jeff Bezos, [*2015 Letter to Shareholders*](https://www.sec.gov/Archives/edgar/data/1018724/000119312516530910/d168744dex991.htm) (Amazon SEC filing, Type 1 one-way vs. Type 2 two-way doors)
  - *Determinism Domain (Cynefin)*: Kurtz & Snowden, [*The New Dynamics of Strategy: Sense-making in a Complex and Complicated World*](https://doi.org/10.1147/sj.423.0462) (*IBM Systems Journal*, 2003); Snowden & Boone, [*A Leader's Framework for Decision Making*](https://hbr.org/2007/11/a-leaders-framework-for-decision-making) (*Harvard Business Review*, 2007)
  - *Verification Oracle Readiness*: Weyuker, [*On Testing Non-Testable Programs*](https://doi.org/10.1093/comjnl/25.4.465) (*The Computer Journal*, 1982); Barr et al., [*The Oracle Problem in Software Testing: A Survey*](https://doi.org/10.1109/tse.2014.2372785) (*IEEE TSE*, 2015)

### Local-first knowledge layout (on demand)

- `.agent/lessons/` (`LESSONS.md` + `cases/{yyyy-MM-dd} {kebab-case}.md`): conditional
  troubleshooting hints with **zero legislative authority** (advisory only - they never
  block Verify or override acceptance criteria).
- `.agent/architecture/` (`ARCHITECTURE.md` + `{topic}.md` + `adr/NNNN-*.md`): durable
  current-state views (`## Scope & Anchors`) and ADRs, created on demand with explicit
  human opt-in and mappable to tracked repo paths (e.g. `docs/architecture/`,
  `docs/adr/`) via `## Overrides of task-workflow`. No `.agent/standards/` directory.
- Persisted task & knowledge records (`plan`, `journal`, `review`, `lesson`, `adr`,
  `architecture`) carry minimal native Google OKF v0.3 YAML frontmatter.
- `skills/task-workflow/scripts/knowledge-check.mjs` mechanically enforces the persisted
  **knowledge** docs read-only (`.agent/lessons/`, `.agent/architecture/`, ADRs, each
  view's `## Scope & Anchors`, plus the read-only legacy `.agent/memory/`) and scans
  `.agent/tasks/` read-only for dangling lesson refs - task-doc frontmatter is never
  validated (usage under *Repository layout* below).

### Repository layout

```text
skills/task-workflow/
├── SKILL.md          # phase state machine & complexity governance
├── references/       # on-demand phase, role, knowledge, and handoff specs
├── assets/           # templates: kanban, plan, journal, review, LESSONS, lesson,
│                     # ARCHITECTURE, architecture-view, adr, completed-index
│                     # terminal-only (never written into task dirs): task-summary,
│                     # clarify-questions
└── scripts/
    └── knowledge-check.mjs # read-only knowledge-store check (lessons, ADRs, anchors)
scripts/
└── validate-skill.mjs # frontmatter, citation, script-syntax, and payload-budget check
```

Validate skill integrity, shipped script syntax, and payload budgets locally:

```bash
node scripts/validate-skill.mjs
```

Check a project's knowledge stores without writing anything (Node built-ins only):

```bash
node skills/task-workflow/scripts/knowledge-check.mjs --root . --json
```

The CLI validates the persisted knowledge docs - `.agent/lessons/` (`LESSONS.md` +
`cases/`), `.agent/architecture/` (`ARCHITECTURE.md` + views + ADRs) including each
view's `## Scope & Anchors`, and the read-only legacy `.agent/memory/`. Task docs under
`.agent/tasks/` are only *scanned* read-only for Direction 2 dangling lesson links;
their own OKF frontmatter is not validated.

Flags: `--lessons-dir`, `--arch-dir`, `--adr-dir`, `--tasks-dir`, `--memory-dir` (path
overrides for mapped layouts), `--base <git-ref>` (adds a non-blocking
`Scope & Anchors` drift pre-check), `--only lessons,architecture,memory`, `--json`,
`--help`. Exit codes: `0` clean, `1` blocking error(s), `2` usage error. The degraded
no-Node fallback lives in `skills/task-workflow/references/knowledge.md`.


# Changelog

Notable changes to the `task-workflow` skill. This repository distributes a single
skill; `README.md` describes what it contains and how to install it.

## [Unreleased]

### Added

- **Prepare intake & baseline alignment** (`references/prepare-phase.md`):
  - Multi-tier task intake priority: direct prompt details -> external project/task
    data sources (Jira, Feishu/Lark, Linear, GitHub/GitLab Issues, etc.) -> automatic
    fallback to local `.agent/kanban.md`.
  - Autonomous local board and task-directory initialization when starting a task,
    without pausing for separate board-entry permission, plus passive archiving of
    already-merged `In Review` tasks.
  - Local-and-remote Git baseline synchronization (`git checkout <base> && git pull
    --ff-only` when clean) so the human and the agent inspect the exact same local code
    during planning, with an explicit warning when the worktree is dirty, has unpushed
    commits, or diverges from remote.
- **Unified scientific Complexity Spec (`L1`–`L4`)** (`references/plan-phase.md`,
  `SKILL.md`):
  - Single complexity rating evaluated *after* automatic codebase exploration across
    five software-engineering indicators: Structural Dispersion, Dependency Coupling
    ($C_a$/$C_e$), Blast Radius & Reversibility (*Two-Way* vs. *One-Way Door*), Cynefin
    Determinism (*Clear / Complicated / Complex*), and Verification Oracle Readiness,
    with a high-risk floor rule (`L3` minimum for any One-Way Door).
  - Complexity-driven human gates and role delegation: `L1` auto-finalizes `plan.md` to
    minimize human interruption; `L2`/`L3` iterate `plan.md` with human review (`L3`
    adding an isolated read-only spec/risk critique); on `L4`, the human decides
    architectural direction while the coordinator drafts `plan.md` and the step-by-step
    task breakdown.
- **Multi-angle 3-lens Verify, coding-standards alignment & fast verification channels**
  (`references/verify-phase.md`, `references/execute-phase.md`, `references/roles.md`,
  `assets/AGENTS.md`):
  - Both `implementer` and `reviewer` actively search and align with repository coding
    standards (`.agent/AGENTS.md`, style guides, linter/formatter rules, local module
    idioms) and reuse existing utilities.
  - Fast repository verification channels (`build`, `typecheck`, `test`, `lint`,
    `format` / `prettier`) are discovered in Plan and executed in both Execute and
    Verify alongside declared project checks.
  - Inspired by Claude Code's `/simplify` workflow, Verify covers three complementary
    lenses (*Intent, Correctness & Safety*, *Reuse, Simplicity & Coding Standards*, and
    *Efficiency*): `L1`/`L2` dispatch **1 isolated `reviewer` covering all 3 lenses**,
    while `L3`/`L4` dispatch **3 parallel isolated `reviewer` subagents** (one lens
    each), deduplicating findings and fixing actionable issues via Execute before
    handing off to the human.

### Changed

- **Post-confirmation Wrap-up & Submit closeout** (`references/verify-phase.md`,
  `references/wrap-up.md`, `references/submit-phase.md`):
  - After Verify passes both tracks, the coordinator presents a consolidated review
    summary and Wrap-up preview for **human local confirmation**.
  - Once confirmed locally, **Wrap-up** runs immediately as a dedicated closeout step
    while session context is intact: distilling project-local `.agent/memory/` lessons
    and approved in-repo ADRs through a **3-tier "experience vs. burden" admission
    self-check** (`Clear keep`, `Clear drop`, and `Borderline - human call` surfaced
    in Verify's Wrap-up preview with zero extra interruption turns), and updating
    `CHANGELOG.md`, followed directly by **Submit** (committing on the task branch,
    pushing and opening a **Draft MR** by default or holding locally via Track A, and
    transitioning task status from `WIP`/`In Progress` to `In Review` in both
    `kanban.md` and external trackers).
- **Complexity-scaled role matrix & deduplicated skill prose** (`SKILL.md`,
  `references/*.md`, `assets/*.md`): `explorer`, `implementer`, and `reviewer`
  delegation scales directly with `L1`–`L4` complexity; removed speculative future-QA
  placeholder notes, trimmed cross-file duplication (reducing always-loaded `SKILL.md`
  by ~28% while preserving all protected invariants and self-contained role briefs),
  separated parallelism-unavailable vs. isolation-unavailable Verify fallbacks, fixed
  cross-file contract nits, and normalized line endings to LF.
- **Project-bound memory & configurable user profile** (`references/knowledge.md`,
  `references/user-profile.md`, `assets/AGENTS.md`): `.agent/memory/` storage policy
  and the user-profile path are declared per project in `.agent/AGENTS.md` rather than
  hardcoding `~/.agents/user-profile.md`.
- Removed the obsolete pre-v1.0 legacy `handoff.md` fallback note from `SKILL.md`
  resume instructions (`journal.md` `## handoff notes` is the sole handoff mechanism).
- **Standardized distribution via `npx skills add`** (`README.md`,
  `scripts/check.mjs`): switched installation instructions to the vendor-neutral
  Agent Skills CLI (`npx skills add <repo-git-url> -g`) and extracted
  machine-agnostic repository checks (frontmatter, internal citations, locale parity)
  into `scripts/check.mjs`.
- Mirrored all updates across `skills/task-workflow/` and
  `locales/zh/skills/task-workflow/`.

### Removed

- `scripts/install.mjs` - removed the machine-specific local installer and its
  hard-coded harness/retirement assumptions from the repository.

## [1.0.0] - 2026-10-28

First tagged version, covering the whole converging series (`46a8a99`, `eed824e`,
`323fe22`, `7a31614`) plus the install convergence below.

### Added

- `scripts/install.mjs` - declarative install with `--dry-run`, `--check` and
  `--restore`, a mandatory pre-write backup, and one hard-coded install path.
- This changelog and `LICENSE` (MIT).
- Optional ADDED/MODIFIED/REMOVED notation in the plan template. It is descriptive
  for the task record only and triggers no automatic promotion.

### Changed

- **Distribution form.** The four governance topics are no longer separately
  installable skills; they are `references/` inside the `task-workflow` parent
  skill. The project's own `assets/MEMORY.md` carries the pointer to
  `references/knowledge.md`, so the write format does not depend on a second skill
  being triggered.
- **One install path.** `~/.agents/skills/task-workflow/`. Installing one skill from
  two discovery paths is a name collision, not redundancy.
- **Reviewer contract.** Verdicts are keyed by acceptance number, with no
  one-to-one task-ID pairing. Unchanged behaviour may reuse existing regression
  checks. `pass` / `fail` / `untested` classify the acceptance behaviour, not the
  verifier process: `fail` is an observed mismatch, while an unavailable prerequisite
  that meant the behaviour never ran is `untested`, even on a non-zero exit.
- **Record ownership.** The plan owns intent and progress; the journal owns the live
  phase and execution evidence. The plan keeps `draft`/`final` and task checkboxes,
  but no `Phase` field and no execution log.
- **Acceptance style.** Given/When/Then is preferred for behaviour; other work states
  a measurable assertion. Every acceptance step names its verification method and
  expected outcome. Trivial self-review stays explicitly degraded, and `untested` is
  never a pass.

### Removed

- Newly added Spec-delta coupling to memory graduation, in `knowledge.md` and
  `wrap-up.md`. The spec delta no longer feeds any write-back or promotion rule.
- The separately installable `wrap-up`, `handoff`, `memory-curation` and
  `user-profile` skills (see *Changed* above).
- The standalone `handoff.md` artifact. Handoff notes are written into `journal.md`'s
  `## handoff notes` section; `~/.agents/agent-workflow/templates/` is no longer a
  template source. New projects scaffold from this repo's
  `skills/task-workflow/assets/`.

### Notes

- There is no remote yet, so `v1.0.0` exists only as a local tag.
- The Chinese variant under `locales/zh/skills/task-workflow/` mirrors the English
  source and is unchanged by the install convergence.
- `LICENSE` makes the repository self-consistent with the license already declared in
  `README.md`. It is not an authorization to publish; if this work is a work product,
  external distribution needs a separate decision.

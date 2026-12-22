# Changelog

All notable changes to the `task-workflow` skill are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html)
using `v`-prefixed Git tags.

## Unreleased

## 1.2.0 - 2026-12-22

### Added

- Task-directory artifact policy: durable task-specific evidence (screenshots, SQL
  scripts, UAT runbooks) now lives under `.agent/tasks/{task}/attachments/`, while
  ephemeral build/test outputs and large raw logs stay in the OS temp directory and
  competing workflow files (`handoff.md`, `todo.md`, `notes.md`, alternate reviews) are
  disallowed.
- Concise output-size guardrails across `explorer`, `implementer`, and `reviewer`
  subagents, plus a pre-handoff acceptance-criteria self-check map for `implementer`.

### Changed

- Reordered `journal.md` so resume hot zones (`Status`, `Pending verification /
  decisions`, `handoff notes`) appear at the top, with monotonic round numbers synced
  between `Status` and `Log` and overwrite-in-place handoff notes.
- `review.md` now overwrites in place on each Verify round (recording round summaries to
  `journal.md` first) and tracks `Round`, `Review scope: full | delta`, dispatch
  metadata, and `Verify failure streak`.
- Trimmed redundant prose across skill reference files to reduce context overhead and
  streamlined `README.md`.

### Fixed

- Terminal confirmation briefs now pull all role run counts, models, and phases strictly
  from `journal.md` (using `unrecorded` / `host-default` when absent) and always display
  the knowledge-triage outcome.
- Clarify rounds now enforce asking only unblocked frontier questions and deferring
  downstream dependent questions to later rounds.
- Delivery summaries now surface before-vs-after regression evidence directly instead of
  leaving it only in `journal.md`.
- `Clear drop` knowledge candidates are now dropped silently without logging them in
  `journal.md` or cluttering the user preview.

## 1.1.0 - 2026-12-20

### Added

- Local-first dual-directory knowledge stores: `.agent/lessons/` for advisory lessons
  and `.agent/architecture/` for topic views and ADRs (with per-project path overrides),
  using native Google OKF v0.3 YAML frontmatter.
- Read-only `knowledge-check.mjs` CLI to validate lesson links, OKF frontmatter,
  architecture anchor paths, and Git drift without mutating the workspace.
- Verify rework delta reviews (defaulting round 2+ to a single targeted delta reviewer)
  and a hard 3-round automatic rework circuit breaker that pauses for human adjudication.
- Mandatory pre-phase Read Gate and a terminal-only Clarify question fallback template.
- Project-level `## Overrides of task-workflow` configuration and a skill payload
  character budget gate in `scripts/validate-skill.mjs`.

### Changed

- Slimmed `SKILL.md` into a phase router while keeping all coordinator checkpoints and
  protected invariants intact.
- Upgraded Clarify to prefer host `grill-me` / `grilling` skills before falling back to
  the built-in question template.
- Streamlined the terminal confirmation brief with explicit opt-in boundaries for
  architecture and tracked documentation writes.
- Renamed `scripts/check.mjs` to `scripts/validate-skill.mjs`.

### Fixed

- Hardened shell fallback self-checks in `references/knowledge.md` against empty
  directories and regex edge cases.
- Added a Wrap-up working-tree drift check so local human edits are re-verified before
  closeout.

### Removed

- `assets/MEMORY.md` - replaced by `.agent/lessons/` (legacy `.agent/memory/` remains
  probed read-only when present).
- `references/user-profile.md` - removed user-profile management from the skill.
- `locales/zh/` - retired the Chinese skill mirror so `skills/task-workflow/` is the
  single authoritative English source.

## 1.0.0 - 2026-12-08

### Added

- End-to-end 6-phase workflow (`Prepare -> Plan -> Implement -> Verify -> Wrap-up ->
  Submit`) with multi-tier task intake (prompt, external tracker, or local
  `.agent/kanban.md`) and Git baseline synchronization.
- Five-indicator complexity rating (`L1`–`L4`, with a mandatory `L3` floor for
  One-Way Door changes) driving human gates and subagent delegation.
- Multi-angle 3-lens Verify (1 unified reviewer on `L1`/`L2`, 3 parallel isolated
  reviewers on `L3`/`L4`) with repository coding-standards alignment and fast
  verification channels.
- Post-confirmation Wrap-up (3-tier knowledge admission triage and `CHANGELOG.md`
  updates) and Submit (commit, push, Draft MR, and board status transition).
- Standardized installation via `npx skills add`.

### Removed

- `scripts/install.mjs` - removed the machine-specific local installer in favor of
  `npx skills add`.

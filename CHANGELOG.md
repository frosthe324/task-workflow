# Changelog

Notable changes to the `task-workflow` skill. This repository distributes a single
skill; `README.md` describes what it contains and how to install it.

## [Unreleased]

### Changed

- `references/knowledge.md`: project memory is now described as **bound to the
  project** rather than stored in whatever way this skill prescribes. Whether
  `.agent/memory/` is committed, ignored, or kept elsewhere is that project's
  decision, and the choice belongs in the project's `.agent/AGENTS.md` so the next
  agent need not guess. The wording previously required cases to "travel with the
  repo" and be reviewable, which dictated storage policy to the user. The self-check's
  baseline note no longer asserts that `memory/` is typically tracked.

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

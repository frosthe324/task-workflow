# Changelog

Notable changes to the `task-workflow` skill. This repository distributes a single
skill; `README.md` describes what it contains and how to install it.

## [Unreleased]

### Added

- **Prepare**, the entry contract for a new task (`references/prepare-phase.md`):
  read-only intake and a verified baseline before any board or task-record write.
- **Risk routing in Plan** (`references/plan-phase.md`): a size-independent route -
  `direct`, `standard`, or `elevated` - chosen from four recorded inputs (scope and
  coupling, uncertainty, impact and reversibility, proof readiness). Size stays an effort
  estimate, and elevated overrides it for authentication or permissions, public contract
  compatibility, migration or data loss, hard rollback, and coupled cross-system change.
  The elevated route adds a read-only spec critique scoped from the existing explorer
  brief, which returns open blockers and evidence gaps and cannot choose the solution,
  approve the plan, or replace Verify. No fourth role is added.
- **Declared project checks** in `.agent/AGENTS.md` - exact approved commands or an
  existing CI check, marked `required` or `advisory`, with applicability and
  environment. A task-specific check can be authorized explicitly in the finalized
  plan; ticket text cannot. There is no mandatory gate file, and no command is
  auto-detected.

### Changed

- `references/knowledge.md`: project memory is now described as **bound to the
  project** rather than stored in whatever way this skill prescribes. Whether
  `.agent/memory/` is committed, ignored, or kept elsewhere is that project's
  decision, and the choice belongs in the project's `.agent/AGENTS.md` so the next
  agent need not guess. The wording previously required cases to "travel with the
  repo" and be reviewable, which dictated storage policy to the user. The self-check's
  baseline note no longer asserts that `memory/` is typically tracked.
- **Verify is two tracks.** Engineering check outcomes and intent acceptance are
  recorded separately - in the journal as raw evidence, and in `review.md` under an
  Engineering checks section of its own. A missing required check blocks Submit even
  when intent passes, and an advisory result never replaces an acceptance verdict. Proof
  form comes from the plan - failing-then-passing regression for behavioral work where
  feasible, existing regression proof for mechanical work.
- **Evidence reuse is explicit.** A prior revision is not automatically green at the
  current one; a result is reused only when its inputs and scope are demonstrably
  unchanged, and the reason is recorded.
- **Submit handles local-only work.** An authorization may cover a stated batch, and a
  commit may stop there: no push, merge request, remote CI call, or tracker write, with
  the board staying in `WIP`. Publication is tied to the verified publish range, so
  later commits on an advanced branch cannot ride an old approval. Publication defaults
  to a draft merge request, and the link is recorded before the board moves to
  `In Review`.
- **Wrap-up has one trigger** - the human reports the merge request approved or merged.
  A local commit, a green CI run, or a session ending is not an archive gate.
  Project-required changelog entries belong to the plan and Verify, never a post-Verify
  append.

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

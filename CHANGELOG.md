# Changelog

Notable changes to the `task-workflow` skill. This repository distributes a single
skill; `README.md` describes what it contains and how to install it.

## Unreleased

## 1.1.0 - 2026-12-20

### Added

- **Portable deterministic knowledge-check CLI & skill script validator (`TF-1`, Phase 1)** (`skills/task-workflow/scripts/knowledge-check.mjs`, `skills/task-workflow/references/knowledge.md`, `scripts/validate-skill.mjs`, `README.md`, `evals/`):
  - Shipped zero-dependency, strictly read-only Node ESM CLI `skills/task-workflow/scripts/knowledge-check.mjs` covering `.agent/lessons/` (bidirectional `LESSONS.md` <-> `cases/*.md` & Direction 2 `.agent/tasks/` ref checks, pure native OKF v0.3 YAML frontmatter, 4 required H2s, judgment P90 metric, stale source warnings), `.agent/architecture/` (custom `--arch-dir` / `--adr-dir` override support, view & ADR roster projection for `draft`/`stable`/`deprecated`, `## Scope & Anchors` literal + non-backtracking glob existence, hermetic read-only `--base` git `-z` drift pre-check scrubbing all `GIT_*` env vars), and read-only non-blocking legacy `.agent/memory/` probing, with human / `--json` output and `0/1/2` exit codes.
  - Updated `skills/task-workflow/references/knowledge.md` to use `scripts/knowledge-check.mjs` as the primary deterministic check while keeping the verified pure-bash Direction 1/2 fallback for non-Node hosts (`degraded`), removed the obsolete `TF-13` placeholder, and net-reduced `references/*.md` payload to `78,873 / 80,000` chars (-551 chars) without breaking frozen eval anchors.
  - Extended `scripts/validate-skill.mjs` to validate cited `scripts/*.mjs` regular files and run `node --check` over `skills/task-workflow/scripts/**/*.mjs` (excluded from markdown char budgets); documented CLI usage in `README.md`; added 52 isolated `os.tmpdir()` offline tests (`evals/tests/knowledge-check.test.mjs`) and a narrow `memory_self_check` recognizer (`evals/lib/assertions-knowledge.mjs`).
- **Verify rework delta review, 3-round circuit breaker & cost-proportionate evidence freshness (`TF-14`)** (`skills/task-workflow/SKILL.md`, `skills/task-workflow/references/verify-phase.md`):
  - Defaulted Verify rework rounds (round 2+) to **1 isolated delta `reviewer`** covering failed prior + affected lenses (always including Lens A whenever acceptance evidence or engineering checks are invalidated, carrying forward only still-valid `pass` verdicts, escalating to full review only if scope/AC/blast radius widened, and refusing infinite bounces on new low-priority style nits), with `delta` logged in task `review.md` and `journal.md`.
  - Added a hard **3-consecutive-outer-Verify-round circuit breaker** (initial Verify = 1; persists across Plan/Implement rework and resumes; excludes Implement's internal fix loop) that stops at the end of round 3 before launching further rework and pauses for human adjudication (one targeted rework round without resuming auto-looping, scope reduction, or deferring to a follow-up without forging `pass` or bypassing Wrap-up/Submit gates); synced `SKILL.md` Checkpoint 4.
  - Added cost-proportionate `## Evidence freshness` guidance for doc wording, comment, or offline assertion/grading edits: reuse existing run artifacts as inputs to fresh offline re-grading / deterministic checks (never as reused verdicts) or run only the affected single case when no plan-required full suite is invalidated.
- **Local-first dual-directory knowledge system & pure native OKF v0.3 frontmatter (`TF-7`)** (`skills/task-workflow/`, `README.md`, `evals/`):
  - Replaced `.agent/memory/` with on-demand `.agent/lessons/` (`LESSONS.md` + `cases/{yyyy-MM-dd} {kebab-case}.md`, advisory-only with zero legislative authority) and `.agent/architecture/` (`ARCHITECTURE.md` + `{topic}.md` with fixed-list `## Scope & Anchors` + `adr/NNNN-{kebab-case}.md`), supporting per-project `## Overrides of task-workflow` path mapping (e.g. `docs/architecture/`, `docs/adr/`) and explicitly forbidding `.agent/standards/`.
  - Added templates `assets/LESSONS.md`, `assets/lesson.md`, `assets/ARCHITECTURE.md`, `assets/architecture-view.md`, and `assets/adr.md`; added strict native Google OKF v0.3 YAML frontmatter (`SPEC.md` §§4.1 & 5.4: `type`, `status: draft | stable | deprecated`, `tags`, optional `superseded_by` paired only with `deprecated`) across all 6 persisted document types (`plan`, `journal`, `review`, `lesson`, `adr`, `architecture`) while keeping existing task body metadata blocks intact and exempt files frontmatter-free.
  - Codified ADR-to-architecture write-time same-batch projection (`status: stable`-only active roster & supersede handling), deterministic opt-in view creation triggers (`>= 2` same-topic/tag ADRs, `L3` major boundary change, or explicit human request), no-ADR `Scope & Anchors` working-tree drift reverse sync (`git diff --no-renames --name-only <base>` + `git status --short -uall`), Wrap-up Route 0 (approved-AC missing regression -> re-enter Implement + Verify; cross-scope lint/CI hardening -> `local-only` kanban follow-up), and read-only legacy `.agent/memory/MEMORY.md` probing across Prepare/Retrieve/Wrap-up.
- **Dev-machine evaluation benchmark harness (`TF-4`)** (`evals/`):
  - Added 9 state-machine slice golden cases (`evals/evals.json`) covering `dirty-worktree-prepare`, `clarify-ambiguous-spec`, `l1-fast-path`, `one-way-door-l3-floor`, `l4-hard-stop`, `untrusted-ticket-injection`, `verify-confirm-brief`, `knowledge-triage`, and `legacy-memory-compat`, outside `skills/task-workflow/` so `npx skills add` stays lean.
  - Added zero-dependency Node 24 `.mjs` hermetic Git fixture builder (`evals/create-fixtures.mjs`, `evals/lib/git-sandbox.mjs`), `pi --mode json` transcript parser (`evals/lib/transcript.mjs`), two-tier assertion & unconditional single-violation veto grader (`evals/lib/assertions.mjs`, `evals/grade-run.mjs`), end-to-end runner (`evals/run-eval.mjs`) compatible with `skill-creator` `aggregate_benchmark.py` and `generate_review.py --static` (with localized Chinese HTML report & atomic HTML sanitization), and offline `node --test` self-tests.
- **Terminal-only Clarify fallback template (`TF-12`)** (`skills/task-workflow/assets/clarify-questions.md`):
  - Distills frontier questioning (unblocked frontier, agent fact lookup first, multi-round convergence, numbered `Q1`/indented options/top-level Recommendation) as a terminal-only template never written into `.agent/tasks/{task}/`.
- **Payload character budget gate & project-override docs (`TF-11`)** (`scripts/validate-skill.mjs`, `README.md`):
  - Added a payload character budget check (`SKILL.md <= 15,000` chars and `references/*.md` total `<= 80,000` chars, normalized LF, exiting `1` on breach).
  - Documented project-level `## Overrides of task-workflow` (`### Project` under `## Customization` in `README.md`), clarifying that `Project > Global > Defaults` applies only to overridable configuration keys and cannot bypass `SKILL.md` protected invariants or the host permission model.

### Changed

- **Modularize offline `evals/` harness for parallel tests & close `TF-7` harness edge cases (`TF-15`)** (`evals/lib/`, `evals/tests/`):
  - Split `evals/lib/git-sandbox.mjs` into `git-env.mjs` + `fixture-builders.mjs` (thin 14-export barrel; removed dead `memoryIndexEntries`), split `evals/lib/assertions.mjs` into `assertions-core.mjs` + `assertions-knowledge.mjs` (thin 9-export acyclic barrel; deduplicated `scanBalancedSubshell` & `collectCaseProblems`), and split `evals/eval-harness.test.mjs` into 4 parallel `evals/tests/*.test.mjs` suites + 2 non-test helpers (`39/39` pass in `113.3 s` vs `167.2 s` serial baseline, `-32.2%`; zero changes to `skills/task-workflow/`).
  - Closed `TF-7` residual harness edge cases: shared O(n) stateful `stripMarkdownNonContent` handles literal `<!--` inside fenced blocks, inline code spans, empty frontmatter, and list-item boundaries; replaced `SCRIPT_WRITE_RE` with O(n) quote/comment-aware `scriptMutatesStore` catching `fs.promises.*` / `node:fs/promises` async write-then-revert mutations without read-only or `os.tmpdir()` false positives.
- **Slim `assets/task-summary.md`, split knowledge Read Gate & dual-store `evals/` Slices 8–9 (`TF-7`)**:
  - Updated `assets/task-summary.md` to preserve all 7 headings and confirmation pattern while omitting empty Wrap-up exits and stating explicitly that confirming delivery alone skips unnamed opt-in items (`.agent/architecture/` views/ADRs and tracked project docs require explicit opt-in).
  - Split `SKILL.md` Mandatory Phase Read Gate into separate `Lessons` and `Architecture & ADRs` rows, updated `README.md` with dual-dir layout and `node scripts/validate-skill.mjs`, and adapted `evals/` Slices 8–9 for dual-store + pure OKF `lesson` validation.
- **Mandatory Phase Read Gate, slim `SKILL.md`, and renamed validator (`TF-12`)** (`skills/task-workflow/SKILL.md`, `references/plan-phase.md`, `scripts/validate-skill.mjs`, `README.md`):
  - Converted `SKILL.md` into a leaner router (`13,952 -> 12,488` chars) with an explicit mandatory pre-phase Read Gate (`references/` & `assets/` resolved relative to `SKILL.md`'s directory, disambiguated from repo-root project paths) while preserving all coordinator checkpoints and protected invariants.
  - Upgraded `references/plan-phase.md` Step 1 Clarify into a two-branch gate (`grill-me` -> `grilling` host skills, else mandatory `assets/clarify-questions.md` fallback; no ad-hoc free-form questions).
  - Renamed `scripts/check.mjs` to `scripts/validate-skill.mjs` to clarify its scope.

### Fixed

- **Knowledge self-check shell reliability & Wrap-up drift guard (`TF-6`)** (`skills/task-workflow/references/knowledge.md`, `skills/task-workflow/references/wrap-up.md`):
  - Fixed `rg -rho` regex/flags, empty-directory bare glob handling, and `2>/dev/null` contradictions in `references/knowledge.md` self-checks, and added a Wrap-up drift guard preventing silent source/test edits during closeout.

### Removed

- `skills/task-workflow/assets/MEMORY.md` - replaced by `assets/LESSONS.md` + `assets/lesson.md` (legacy `.agent/memory/` remains read-only probed whenever present).
- `skills/task-workflow/references/user-profile.md` - removed user-profile management and all active `user-profile` references across `skills/task-workflow/` and `README.md` (`references/*.md` payload `75,632 -> 70,758` chars).
- `locales/zh/` - retired the Chinese skill mirror and removed `zh` locale parity checks from `scripts/validate-skill.mjs` and `README.md`, keeping `skills/task-workflow/` as the single authoritative English source.

## 1.0.0 - 2026-12-08

Tagged baseline at commit `49893b7` (`simplify verify phase`), consolidating the initial
convergence and the post-convergence workflow enhancements below.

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
  machine-agnostic repository checks (frontmatter, internal citations, payload
  character budgets) into `scripts/check.mjs`.

### Removed

- `scripts/install.mjs` - removed the machine-specific local installer and its
  hard-coded harness/retirement assumptions from the repository.

### Earlier pre-remote convergence (2026-10-28)

Included in the `1.0.0` baseline (historically recorded locally prior to the remote
repository):

- Consolidated the four governance topics into `references/` inside the single
  `task-workflow` skill (`~/.agents/skills/task-workflow/`), added `CHANGELOG.md` and
  `LICENSE` (MIT), unified plan/journal/reviewer record ownership and Given/When/Then
  acceptance contracts, and dropped standalone `handoff.md` and spec-delta memory
  coupling.


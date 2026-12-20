# Implement Phase

Implement the finalized plan on the task branch according to its Complexity Level,
aligned with the shared coding-standards list distributed by the coordinator, and
verified through a hard completion gate before handing off to Verify.

Artifact: project code changes, plus execution evidence in `journal.md` and ticked
task checkboxes in `plan.md`. The `implementer` role never edits `.agent/` task or
knowledge records - the coordinator owns those.

## Steps

1. **Pass the Implement entry gate (do not modify project code until all hold):**
   - **VCS present** - is the working directory a repository? If not, skip the worktree
     and branch checks below and confirm with the human before modifying code.
   - **Worktree clean** - no unrelated uncommitted changes (untracked `.agent/` task
     files are fine when gitignored; if tracked, keep commits scoped). Never switch
     branches over dirty project files.
   - **Dedicated task branch in place** - create or check out the task branch (e.g.,
     `feat/{task-id}`) off the aligned baseline commit. Never commit task code onto
     `master`/`main` unless the human explicitly asks.
   - **Plan finalized** - `plan.md` carries a `Complexity` rating of `L1`–`L3` and
     `Status: final` (auto-finalized for unambiguous `L1`; human plan approval recorded
     for `L2`/`L3`). An `L4` task never enters Implement directly - it must first be
     reduced to `L1`–`L3` or split into `L1`–`L3` sub-tasks in Plan.
2. **Dispatch by Complexity Level (distribute the shared standards list):**
   Pass the finalized `plan.md`, target task branch, and the frozen **Coding standards**
   list & reusable helpers from `journal.md` `## Findings` so `implementer` follows the
   exact same standards source that `reviewer` will enforce in Verify:
   - **`L1` (Low)**: The coordinator may implement directly, or delegate to an isolated
     `implementer` (`references/roles.md`) when context isolation helps.
   - **`L2` (Medium)**: Load the `implementer` brief into an isolated context with the
     finalized `plan.md`, relevant `## Findings` (shared coding standards, reusable
     utilities, fast check commands), and target task branch.
   - **`L3` (High)**: Delegate to an isolated `implementer`. When the change list has
     clearly independent dependency waves or disjoint subsystems, the coordinator may
     dispatch sequential wave runs (or parallel runs on disjoint file sets) and verify
     integration between waves.
   - *(Host fallback)*: If isolated delegation is unavailable or prohibited, the
     coordinator implements under the `implementer` contract and records `degraded` in
     `journal.md`.
3. **Align with distributed coding standards & existing abstractions.** Before and
   during coding, follow the shared coding-standards list distributed by the
   coordinator (consulting referenced style docs/configs as needed) and reuse existing
   repository helpers/utilities rather than duplicating logic.
4. **Implement in dependency order.** Follow `depends:` edges in `plan.md`, not raw ID
   order. Each `implementer` run reports completed task IDs (`T1`, `T2`, ...), changed
   files, and exact gate outputs; the coordinator ticks completed items in `plan.md`.
5. **Clear the completion gate (hard check before finishing Implement).** Before
   declaring implementation complete or returning to the coordinator, `implementer`
   must verify every applicable channel on the current diff and report exact command
   evidence:
   - **Formatting** (`format` / `prettier`, etc.), **lint**, **build / typecheck**,
     and **tests** (task-specific regression tests named in `plan.md` + fast repo test
     target), plus any other project-declared check.
   - **Fail = do not hand off**: fix formatting, lint, compile, or test failures inside
     Implement and re-run until green. If blocked by a broken plan assumption or
     unavailable environment, stop and report `blocked` explicitly instead of passing
     broken code to Verify.
   - **Honest channel accounting**: mark absent repo channels as `not configured` and
     missing tools/environments as `untested (reason)` - never omit silently or claim
     a pass from memory.
6. **Record in `journal.md`.** Append a round entry under `## Log` recording `Re-entry`
   status (`none`, or source phase + reason when reworking), `Dispatched` role count
   and model (known model ID or `host-default`; note `degraded` on fallback), completed
   task IDs, changed files, per-channel completion-gate commands and results (raw
   evidence for Verify), and any minor implementation notes.

## If the plan turns out wrong

Stop. Do not improvise around broken assumptions or conflicting constraints. Return to
**Plan**: update `plan.md`, re-check complexity (escalating if an `L1` task revealed
`L2`+ coupling or risk), obtain human approval when required by the complexity gate,
re-finalize, and re-enter Implement as a new round.

## Then

Proceed directly to **Verify** (`references/verify-phase.md`).

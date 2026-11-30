# Execute Phase

Implement the finalized plan on the task branch according to its Complexity Level.

Artifact: project code changes, plus execution evidence in `journal.md` and ticked
task checkboxes in `plan.md`. The `implementer` role never edits `.agent/` task
records - the coordinator owns those.

## Steps

1. **Pass Preflight (`SKILL.md`).** Confirm VCS status, clean worktree, dedicated task
   branch checked out from the aligned baseline commit (e.g., `feat/{task-id}`), and
   `plan.md` marked `Status: final` (with `L2`/`L3` human plan approval recorded). Do
   not touch code if Preflight fails.
2. **Dispatch by Complexity Level:**
   - **`L1` (Low)**: The coordinator may implement directly, or delegate to an isolated
     `implementer` (`references/roles.md`) when context isolation helps.
   - **`L2` (Medium)**: Load the `implementer` brief into an isolated context with the
     finalized `plan.md`, relevant `## Findings`, and target task branch.
   - **`L3` (High)**: Delegate to an isolated `implementer`. When the change list has
     clearly independent dependency waves or disjoint subsystems, the coordinator may
     dispatch sequential wave runs (or parallel runs on disjoint file sets) and verify
     integration between waves.
   - *(Host fallback)*: If isolated delegation is unavailable or prohibited, the
     coordinator executes under the `implementer` contract and records `degraded` in
     `journal.md`.
3. **Implement in dependency order.** Follow `depends:` edges in `plan.md`, not raw ID
   order. Each `implementer` run reports completed task IDs (`T1`, `T2`, ...), changed
   files, and exact check outputs; the coordinator ticks completed items in `plan.md`.
4. **Run planned checks.** Execute the unit/regression tests and checks named in the
   plan and capture exact commands and exit/output evidence.
5. **Record in `journal.md`.** Append a round entry under `## Log` recording completed
   task IDs, changed files, test commands and results (raw evidence for Verify), and
   any minor implementation notes.

## If the plan turns out wrong

Stop. Do not improvise around broken assumptions or conflicting constraints. Return to
**Plan**: update `plan.md`, re-check complexity (escalating if an `L1` task revealed
`L2`/`L3` coupling or risk), obtain human approval when required by the complexity
gate, re-finalize, and re-enter Execute as a new round.

## Then

Proceed directly to **Verify** (`references/verify-phase.md`).

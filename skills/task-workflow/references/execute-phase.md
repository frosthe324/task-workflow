# Execute Phase

Implement the finalized plan on the task branch according to its Complexity Level,
aligned with the project's coding standards and verified through fast local checks.

Artifact: project code changes, plus execution evidence in `journal.md` and ticked
task checkboxes in `plan.md`. The `implementer` role never edits `.agent/` task
records - the coordinator owns those.

## Steps

1. **Pass Preflight (`SKILL.md`).** Confirm VCS status, clean worktree, dedicated task
   branch checked out from the aligned baseline commit (e.g., `feat/{task-id}`), and
   `plan.md` marked `Status: final` - auto-finalized for `L1`, human plan approval
   recorded for `L2`/`L3`, and human architectural sign-off plus the approved plan /
   breakdown recorded for `L4`. Do not touch code if Preflight fails.
2. **Dispatch by Complexity Level:**
   - **`L1` (Low)**: The coordinator may implement directly, or delegate to an isolated
     `implementer` (`references/roles.md`) when context isolation helps.
   - **`L2` (Medium)**: Load the `implementer` brief into an isolated context with the
     finalized `plan.md`, relevant `## Findings` (including coding standards & reusable
     utilities), and target task branch.
   - **`L3` / `L4` (High / Approved Extreme)**: Delegate to an isolated `implementer`.
     When the change list has clearly independent dependency waves or disjoint
     subsystems, the coordinator may dispatch sequential wave runs (or parallel runs on
     disjoint file sets) and verify integration between waves.
   - *(Host fallback)*: If isolated delegation is unavailable or prohibited, the
     coordinator executes under the `implementer` contract and records `degraded` in
     `journal.md`.
3. **Align with project coding standards & existing abstractions.** Before and during
   coding, actively consult discovered coding conventions (`.agent/AGENTS.md`, style
   guides, linter/formatter configs, and neighboring code idioms) and reuse existing
   repository helpers/utilities rather than duplicating logic.
4. **Implement in dependency order.** Follow `depends:` edges in `plan.md`, not raw ID
   order. Each `implementer` run reports completed task IDs (`T1`, `T2`, ...), changed
   files, and exact check outputs; the coordinator ticks completed items in `plan.md`.
5. **Run fast verification channels & planned tests.** Before concluding Execute, run:
   - task-specific unit/regression tests named in `plan.md`; and
   - available fast repository verification channels (`format` / `prettier`, `lint`,
     `build` / `typecheck`, fast `test` target), fixing any formatting, lint, compile,
     or test regressions right inside Execute rather than handing broken code to Verify.
6. **Record in `journal.md`.** Append a round entry under `## Log` recording completed
   task IDs, changed files, exact verification commands and results (raw evidence for
   Verify), and any minor implementation notes.

## If the plan turns out wrong

Stop. Do not improvise around broken assumptions or conflicting constraints. Return to
**Plan**: update `plan.md`, re-check complexity (escalating if an `L1` task revealed
`L2`+ coupling or risk), obtain human approval when required by the complexity gate,
re-finalize, and re-enter Execute as a new round.

## Then

Proceed directly to **Verify** (`references/verify-phase.md`).

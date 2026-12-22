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
   Pass the finalized `plan.md`, target task branch, and `journal.md` `## Findings`
   (frozen **Coding standards** list, reusable helpers, fast check commands) so
   `implementer` enforces the same standards `reviewer` checks in Verify:
   - **`L1` (Low)**: Coordinator implements directly or delegates to an isolated
     `implementer` (`references/roles.md`).
   - **`L2` (Medium)**: Delegate to an isolated `implementer`.
   - **`L3` (High)**: Delegate to an isolated `implementer`; for independent dependency
     waves or disjoint subsystems, dispatch sequential waves (or parallel runs on
     disjoint file sets) and verify integration between waves.
   - *(Host fallback)*: If isolation is unavailable/prohibited, coordinator implements
     under the `implementer` contract and logs `degraded` in `journal.md`.
3. **Align with standards & existing abstractions.** Follow the distributed standards
   list (consulting referenced docs/configs as needed) and reuse existing helpers.
4. **Implement in dependency order.** Follow `depends:` edges in `plan.md`, not raw ID
   order. `implementer` reports completed task IDs (`T1`, `T2`, ...), changed files, and
   gate outputs; coordinator ticks completed items in `plan.md`.
5. **Clear the completion gate (hard check before finishing Implement).** On the final
   diff, `implementer` must:
   - Run every applicable channel (`format` / `prettier`, `lint`, `build` / `typecheck`,
     plan-named + fast repo `test`, project-declared checks) and report exact command,
     exit code, and decisive output. For behavioral fixes, capture before-vs-after
     regression evidence (command + pre-fix failing count/outcome -> post-fix passing
     result).
   - **Pre-handoff AC self-check**: verify every numbered `plan.md` acceptance criterion
     with concrete evidence mapping before handing back to Verify.
   - **Fail = do not hand off**: fix failures inside Implement and re-run until green;
     if blocked by broken plan assumptions or missing environment, report `blocked`.
   - **Honest accounting**: mark absent channels `not configured` and missing tools
     `untested (reason)` - never omit or claim pass from memory.
   - **Temp-only outputs**: write ephemeral build/test outputs and large raw logs only to
     the OS temp directory, never under `.agent/tasks/{task}/`.
6. **Record in `journal.md`.** Append a `## Log` round entry (keeping `## Status` in
   sync) with `Re-entry`, `Dispatched` (role count, model or `host-default`, `degraded`
   on fallback), completed task IDs, changed files, per-channel command + exit code +
   decisive 3-5 line outputs + relative evidence links (never full stdout dumps), and
   concise notes. Surface key before-vs-after regression evidence (test command +
   pre-fix failure -> post-fix pass) in the final delivery summary/response, never
   hiding it solely inside `journal.md`. Enforce `SKILL.md`'s task-directory artifact
   policy (coordinator stores durable task-specific evidence only in `attachments/`,
   linked by relative path; keeps ephemeral outputs/logs in OS temp dir; creates no
   competing workflow records).

## If the plan turns out wrong

Stop. Do not improvise around broken assumptions or conflicting constraints. Return to
**Plan**: update `plan.md`, re-check complexity (escalating if an `L1` task revealed
`L2`+ coupling or risk), obtain human approval when required by the complexity gate,
re-finalize, and re-enter Implement as a new round.

## Then

Proceed directly to **Verify** (`references/verify-phase.md`).

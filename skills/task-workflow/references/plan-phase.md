# Plan Phase

Turn a picked task into a *finalized* plan. No project code is touched in this phase.

Artifact: `plan.md`. The phase is done only when `plan.md` is marked `Status: final`
and the human has agreed.

## Steps

1. **Clarify** - resolve what the task actually requires before designing anything.
   Delegate to the `grilling` skill: it works a design tree in rounds, finds facts
   itself (dispatch an explorer for environment facts rather than asking the human),
   and stops when the frontier is empty. Do not leave this phase while any branch is
   still silently assumed.
2. **Decide whether to explore.** After a cheap pre-scan (read the board entry,
   `MEMORY.md`, `AGENTS.md`, and `ls`/grep the likely area), propose a size -
   XS/S/M/L - and whether exploration is needed. The **human decides**; the proposal
   just makes the default evidence-based. Bias toward exploring when unsure: a plan
   written without having read the code is the expensive failure.
3. **Explore (if chosen).** Fill the `explorer` role (`roles.md`). File its output
   under the journal's `## Findings`. Shape the brief by what the plan must contain.
4. **Draft `plan.md`.** See the required shape below.
5. **Iterate with the human** until the plan is right. Expect multiple rounds.
6. **Finalize.** Set `Status: final`. Only then may Execute begin.

## `plan.md` required shape

- **Goal** - one sentence.
- **Change list** - concrete steps, each naming the files/symbols it touches.
- **Tests** - what will be added or changed, and how it will be run.
- **Acceptance steps** - a numbered list, each independently verifiable. The verify
  phase checks these one by one, so they must be checkable, not aspirational.
- **Execution log** - filled during Execute, one block per round.
- **Status** - `draft` or `final`, plus the current phase.

A plan without verifiable acceptance steps is not ready to finalize.

## Record

Keep `## Decisions` and `## Status` current in `journal.md` as the plan is shaped.
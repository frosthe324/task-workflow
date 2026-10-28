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
6. **Finalize.** Run the consistency check below, fix what it finds, then set
   `Status: final`. Only then may Execute begin.

## `plan.md` required shape

- **Goal** - one sentence.
- **Change list** - one line per step, each a stable ID (`T1`, `T2`, ...) naming the
  files/symbols it touches and what it depends on. Execute ticks these off; the journal
  references the IDs, not the review.
- **Tests** - what will be added or changed, and how it will be run.
- **Acceptance steps** - a numbered list, each independently verifiable with a stated
  verification method and expected outcome. Prefer **Given / When / Then** for
  behavioural changes; for metrics, static/config, or docs checks state a measurable
  assertion (reusing an existing regression test is fine). Aspirational steps
  ("works correctly") are not acceptance steps.
- **Spec delta** (optional) - only if the task changes durable behaviour or standards the
  project documents elsewhere. Each entry labelled `ADDED` / `MODIFIED` / `REMOVED`
  against the current documented truth; descriptive notation only, it feeds no automatic
  promotion or separate write-back.
- **Status** - `draft` or `final`. The journal alone owns the live phase, execution log,
  and evidence.

A plan without verifiable acceptance steps is not ready to finalize.

## Before finalizing: consistency check

Run this just before setting `Status: final`. A defect caught here is far cheaper than
one caught in Verify:

- Every acceptance step is verifiable as written, and every substantive change is covered
  by at least one acceptance step's verification - not one test per file or task.
- Every `depends:` names a known task ID, and no task depends on itself or forms a cycle.
- Acceptance steps do not contradict each other, nor any hard constraint in
  `.agent/AGENTS.md` or settled judgment in `MEMORY.md`. Where memory is unknown,
  conflicting, or stale, investigate and resolve it - do not treat it as fixed.

Fix what it finds, then finalize.

## Record

Keep `## Decisions` and `## Status` current in `journal.md` as the plan is shaped.

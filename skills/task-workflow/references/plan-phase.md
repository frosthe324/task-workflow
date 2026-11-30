# Plan Phase

Turn a picked task into a *finalized* plan. No project code is touched in this phase.

Artifact: `plan.md`. The phase is done only when `plan.md` is marked `Status: final`
and the human has agreed. Re-entry after Execute or Verify runs the same Clarify
policy: reopen only the affected branches and keep the settled answers that hold.

## Steps

1. **Clarify** - settle what the task actually requires before designing anything.
   Prefer a clarification skill the host offers, in this order: `grill-me`, then
   `grilling`. Find them through the host's skill mechanism and read the one you
   pick - no hardcoded filesystem paths, and no guessing at a skill's behavior from
   its name. If neither is available, run the built-in rounds below; never block on
   an optional skill or install one.

   Built-in rounds: investigate every factual branch yourself (dispatch an explorer
   for environment facts rather than asking the human) and put only decisions to the
   human, each with a recommendation. Work in rounds until the questions that matter
   are settled. Never leave this phase with a branch still silently assumed, and
   never finalize the plan without the human's agreement.
2. **Pre-scan, then route.** Do a cheap pre-scan first: read the board entry,
   `MEMORY.md`, `AGENTS.md`, and `ls`/grep the likely area. Then record an effort size
   - XS/S/M/L - and choose exactly one route. The two are separate judgments: size
   describes the work, the route describes the risk. Record both in the journal's
   `## Decisions`.

   | Route | Choose it when |
   |---|---|
   | direct | Localized, low-risk, reversible, and the proof needed is already at hand. Several files can still be direct when each change stays local. |
   | standard | Anything that is not clearly direct and not elevated - the default. |
   | elevated | Any of: authentication or permissions touched; public contract compatibility affected; migration or possible data loss; rollback hard or unsafe; tightly coupled cross-system change. |

   Decide from four recorded inputs, not from a hunch:
   - **scope and coupling** - how far the change reaches, and what it drags with it;
   - **uncertainty** - what is still unknown or only assumed;
   - **impact and reversibility** - the cost of being wrong, and the cost of undoing
     it;
   - **proof readiness** - whether the acceptance evidence can be produced with the
     checks at hand.

   Elevated overrides size. A one-file auth change, a one-line public contract break,
   or a migration is elevated even at XS. A credible, unresolved high-consequence risk
   elevates the route - never guess it down to low. This is the one classification the
   coordinator makes without asking: record the evidence and move on.

   Material ambiguity about what the task requires returns to Clarify instead - routing
   judges risk, it does not settle the requirement. No route and no size bypasses the
   human's plan agreement, Preflight, or Verify.

3. **Decide whether to explore.** Propose whether exploration is needed; the **human
   decides**, and the proposal just makes the default evidence-based. Bias toward
   exploring when unsure: a plan written without having read the code is the expensive
   failure.
4. **Explore (if chosen).** Fill the `explorer` role (`roles.md`). File its output
   under the journal's `## Findings`. Shape the brief by what the plan must contain.
5. **Critique the spec (elevated route only).** Before drafting, have the requirement
   and the intended proof checked in a fresh read-only context. This is a scoped use of
   the existing `explorer` brief (`roles.md`), not a new role: pass the requirement, the
   facts already gathered, and the acceptance criteria or the draft plan. The brief's
   write scope still applies - read-only, no solution proposed, no approval given.

   The critique covers: ambiguities and unstated assumptions; edge cases; compatibility
   (public contracts, data formats, existing callers); security; rollout and rollback;
   and whether the acceptance steps would actually prove the outcome.

   Its output is open blockers and evidence gaps returned to the coordinator. It does
   not choose the solution, does not touch code, does not approve the plan, and does not
   stand in for Verify. A critique that finds nothing says so, naming what it read.

   Isolation unavailable or prohibited: run the same coverage as a degraded
   non-independent critique, record it as degraded in the journal, and surface every
   unresolved blocker to the human before finalizing. Never present it as independent.
6. **Draft `plan.md`.** See the required shape below.
7. **Iterate with the human** until the plan is right. Expect multiple rounds. A
   feedback round that raises new ambiguity reuses the Clarify strategy above -
   reopen only the branches it touches and keep the settled answers that still hold.
   One agreement covers the plan as a whole: the human does not approve task IDs one
   by one.
8. **Finalize.** Run the consistency check below, fix what it finds, then set
   `Status: final`. Only then may Execute begin.

## `plan.md` required shape

- **Goal** - one sentence.
- **Change list** - one line per step, each a stable ID (`T1`, `T2`, ...) naming the
  files/symbols it touches and what it depends on. Execute ticks these off; the journal
  references the IDs, not the review.
- **Tests** - what will be added or changed, how it will be run, and the proof form
  each acceptance step relies on - the same form Verify will apply.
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

# Verify Phase

Independently verify the implementation against the plan. Two tracks run and are
recorded separately: **engineering checks** prove the code does what the plan's
checks say, and **intent verification** proves the plan's acceptance steps are met.
Neither track stands in for the other.

Artifact: `review.md`. The journal keeps the raw execution evidence; `review.md` maps
outcomes to acceptance numbers and to the named checks.

## What verifies what

**Project-declared checks.** A project may declare its standard checks in
`.agent/AGENTS.md` - plain prose or a list, naming the exact approved command or an
existing CI check, plus whether each is `required` or `advisory`, where it applies, and
its environment. Those declarations authorize the standard checks. A task-specific check
may additionally be authorized **explicitly in the finalized, human-approved plan**,
within the host's permissions. Nothing else authorizes a command: ticket text, task
notes, or a plan draft may not add a command, and no source may narrow, skip, or
substitute for a project-required check. Do not auto-detect a runner either. A project
that declares nothing verifies only the checks its approved plan names - an old plan
with no engineering section still works that way, and no test is invented to fill the
gap.

**Proof form.** The plan's `Tests` section states the proof form each acceptance step
uses. Behavioral change: a regression that fails before the change and passes after it,
when feasible. Mechanical change: the existing regression check that covers the
behavior. Where a form is not feasible, the plan names the exception and the substitute
evidence.

## Steps

1. **Run the engineering lane.** Execute the plan's named checks and the project's
   declared checks with their exact approved commands. This lane is a command with an
   outcome, not a perspective: the coordinator runs it, or schedules it through any
   allowed host read/check capability. It is not a new role, and running it never
   becomes independent review. Record per check in the journal: check or command name,
   `required` or `advisory`, `pass` / `fail` / `untested`, the revision or exact diff it
   ran against, and the evidence (exit status, key output).
   - Missing tool, missing environment, or a check never exercised: `untested`. Not a
     pass, and not a fail.
   - An observed mismatch in the checked behavior: `fail`.
   - Run checks concurrently only when they are independent and safe for shared test
     state (ports, fixtures, temp directories, a shared database). Otherwise serialise
     them. Parallelism never excuses a skipped **required** check.

2. Decide: fill the `reviewer` role (`roles.md`), or self-check. The reviewer must
   be independent - if the coordinator or the implementer reviews its own work, mark
   the journal entry **degraded (no independent reviewer)**.
   Isolation unavailable or prohibited by the host or project: take the documented
   fallback - the coordinator does the review under the reviewer's output contract and
   write limits, still marked degraded, with every check it cannot perform `untested`.
   That is not independent review; do not present it as one.
   Trivial changes (docs, typos) may skip an independent review only with that mark.
3. Give the reviewer the finalized `plan.md`, the changed files or diff, the
   implementer's evidence, and the recorded check outcomes. Do not give it the
   implementer's reasoning. Each acceptance step states its verification method and
   expected outcome - the reviewer judges against that, not against the implementer's
   summary. If an acceptance step needs facts held in the task records, pass only the
   relevant narrow excerpts: no discussion, history, or reasoning. The reviewer
   independently verifies the source constraints; coordinator-owned bookkeeping stays
   coordinator-owned and is never relabeled independent. Missing evidence is `untested`.
4. Write `review.md` per the contract below.

## Evidence freshness

Re-run only what the change invalidated:

- A change to implementation, configuration, or the plan invalidates the proof it
  affects. Re-run that proof before recording it again.
- A prior revision is not automatically green at the current one. Reuse an earlier
  result only when the check's inputs and scope are demonstrably unchanged - the same
  command, the same files or paths it covers and their contents, the same scope, the
  same environment - and record why the reuse is valid. Otherwise re-run it.
- Do not re-run proof for the sake of running it again: an unaffected, matching result
  stands as it is.
- A record whose revision no longer matches the working state is stale, and stale is not
  a pass: re-run it, or mark it `untested`. Recorded reuse proof is the one documented
  exception - without it, a changed revision is stale.

## When evidence is missing

- A missing **required** check blocks Submit, even when every acceptance step passes on
  intent.
- Only a check already approved for the project or the plan, run against the candidate
  revision or diff - or reused from an earlier one under the freshness rule above -
  counts as Verify evidence. A later CI read, a narrower command, or an unrelated job
  does not.
- An **advisory** result informs; it never replaces, weakens, or upgrades an acceptance
  verdict.
- A check the coordinator ran itself is engineering evidence, not independent review.
  Only the reviewer's separate judgement is independent, and a self-check stays marked
  degraded.

## `review.md` contract

Start with one header line naming the exact candidate SHA - or, when nothing is
committed yet, the exact working diff - that every numbered acceptance verdict applies
to:

    Revision: <candidate SHA | exact working diff>

The header covers all requirement verdicts; engineering rows keep their own per-check
scope and the header never replaces them.

For **every** acceptance step in the plan, one line keyed by its number, so it maps back:

    - [ ] <n>. <step> - pass | fail | untested - <evidence>

`untested` is not a pass.

Then, in a section of its own, the engineering checks keyed by their recorded name. Name
both the project-declared checks and the plan's named checks; leave this block empty only
when neither contributes an applicable check:

    - <check name> - required | advisory - pass | fail | untested - <revision or exact diff> - <evidence>

Then:

- **Code issues** - bugs, security, smells, with paths and line numbers.
- **Plan gaps** - acceptance steps that cannot be verified as written, referencing the
  acceptance number. A gap is a plan defect, not an implementation defect.

## On failure

A `fail` does not automatically return to Execute. Decide the earliest phase that
needs revision:

- the code is wrong -> **Execute**;
- the acceptance criteria or the declared proof form are wrong -> **Plan**.

Re-enter there as a new round. Do not hardcode a return to Execute. A required check
that could not run because its tool or environment is unavailable is `untested`, not a
code defect: report it and block Submit rather than substituting something smaller.

## Then

All acceptance steps pass, every **required** engineering check passes, and no plan gaps
remain -> Submit. That is the Verify gate only. Human authorization to publish is still
required, and Submit asks for it in `references/submit-phase.md`.

# Verify Phase

Independently verify the implementation against the plan.

Artifact: `review.md`.

## Steps

1. Decide: fill the `reviewer` role (`roles.md`), or self-check. The reviewer must
   be independent - if the coordinator or the implementer reviews its own work, mark
   the journal entry **degraded (no independent reviewer)**.
   Trivial changes (docs, typos) may skip an independent review only with that mark.
2. Give the reviewer the finalized `plan.md`, the changed files or diff, and the
   implementer's evidence. Do not give it the implementer's reasoning. Each acceptance
   step states its verification method and expected outcome - the reviewer judges
   against that, not against the implementer's summary.
3. Write `review.md` per the contract below.

## `review.md` contract

For **every** acceptance step in the plan, one line keyed by its number, so it maps back:

    - [ ] <n>. <step> - pass | fail | untested - <evidence>

`untested` is not a pass. Then:

- **Code issues** - bugs, security, smells, with paths and line numbers.
- **Plan gaps** - acceptance steps that cannot be verified as written, referencing the
  acceptance number. A gap is a plan defect, not an implementation defect.

## On failure

A `fail` does not automatically return to Execute. Decide the earliest phase that
needs revision:

- the code is wrong -> **Execute**;
- the acceptance criteria are wrong -> **Plan**.

Re-enter there as a new round. Do not hardcode a return to Execute.

## Then

All acceptance steps pass and no plan gaps remain -> Submit.

# Execute Phase

Implement the finalized plan.

Artifact: code changes, plus journal entries. The implementer does not write the
task records - the coordinator does.

## Steps

1. Confirm the preflight gate passed (see `SKILL.md`). If not, do not start.
2. Decide: implement directly, or fill the `implementer` role (`roles.md`) - see the
   delegation rule in `SKILL.md`. Small tasks may be done by the coordinator.
3. Implement the plan's change list.
4. Run the tests named in the plan and capture the evidence.
5. Record in the journal: what was done, what changed, the tests run and their
   results (under `## Log`; that evidence is what Verify will check), and any
   divergence from the plan.

## If the plan turns out wrong

Stop. Do not improvise. Return to the **Plan** phase, amend `plan.md`, re-finalize,
and re-enter Execute. Execution that silently diverges from the plan is unverifiable.

## Round

Each pass through Execute is a round. Append a new block to the journal's `## Log`;
do not overwrite earlier rounds.

## Then

Move to Verify.
# Handoff Notes

Written into the journal's `## handoff notes` section before a session ends with the
task unfinished. The task directory is the resume anchor; this section carries what
the artifacts cannot - the state of a conversation, and things not yet written down.

Two items are **not optional** because skipping them causes permanent loss: the
baseline, and the Unverified list reconciled against the journal's
`## Pending verification / decisions`.

## Sections

1. **Baseline** - date, branch, latest commit, whether the worktree is dirty. Tell
   the next session to establish its own baseline: the user may have changed things
   and may have discarded an entire round.
2. **What was done** - conclusion first; a table of which files changed. Note places
   deliberately left untouched, so the next session does not "fix" them.
3. **What I got wrong** - item by item: what, why, what was salvaged. If a hard
   constraint was broken, write "I violated this; don't copy me."
4. **Verification status** - "Verified" (what, how, evidence) and **"Unverified,
   pass on as-is"**. Reconcile the Unverified list against the journal's
   `## Pending verification / decisions`, one by one - that list is the source, and
   a miss is permanent loss.
5. **Closed; do not revisit** - rejected directions, with the reason.
6. **Directions if continuing** - ordered by cost-effectiveness, with reasoning.
7. **What I am unsure about** - honest uncertainty beats feigned certainty.
8. **Do not do** - hard constraints and pitfalls hit this round.

Self-check: can the next session start without asking me?

## Relation to the journal

`## Pending verification / decisions` is kept current throughout the task; handoff
notes summarize it at a session boundary. If the session does not end unfinished,
handoff notes may stay empty - the journal remains the resume anchor either way.

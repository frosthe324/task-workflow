# Handoff Notes

Written into `journal.md` `## handoff notes` before an unfinished session ends (leave
empty if finished cleanly). **Strictly overwrite-in-place**: keep only the single latest
handoff; never append historical blocks. Keep `## Status` in sync whenever updating
`## handoff notes`; stale handoffs never override `## Status` or live workspace state.

Two items are **mandatory**: the baseline, and reconciling unverified items by reference
to `## Pending verification / decisions` (never copy pending lists, test matrices, or
full file tables).

## Sections

1. **Baseline** - date, branch, HEAD SHA, dirty state; remind next session to re-check
   live workspace state first.
2. **What was done** - conclusion first, changed-area summary (`git diff --stat`
   pointer, not a file table), and areas deliberately untouched.
3. **What I got wrong** - what, why, what was salvaged; flag broken hard constraints
   explicitly (`"I violated this; don't copy me."`).
4. **Verification status** - concise "Verified" pointer to `## Log` + reconciliation
   with `## Pending verification / decisions` by reference (add new open items there).
5. **Closed; do not revisit** - rejected directions + reason.
6. **Directions if continuing** - ordered by cost-effectiveness + reason.
7. **What I am unsure about** - honest uncertainty.
8. **Do not do** - hard constraints and pitfalls hit this round.

Self-check: can the next session resume from `## Status` + `## Pending verification /
decisions` + `## handoff notes` without asking?

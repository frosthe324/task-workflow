---
type: review
tags: []
---

# {Task title} Review

> Produced by the verify phase (`references/verify-phase.md`). Artifact: `review.md`.
> Dispatched as 1 isolated `reviewer` covering Lenses A+B+C on `L1`/`L2`, or as
> 3 parallel isolated `reviewer` subagents (one lens each) on `L3`.

<!-- Exact candidate SHA, or exact working diff summary when uncommitted. -->
Revision: {candidate SHA | exact working diff}

## Acceptance steps

<!-- One line per acceptance step in plan.md, keyed by its number (Lens A). -->
- [ ] {n}. {step} - pass | fail | untested - {evidence}

## Engineering checks

<!-- Fast verification channels (build/typecheck/test/lint/prettier), project-declared
     checks, and plan-named checks. Missing or failing required checks block Wrap-up/Submit. -->
- {check name} - required | advisory - pass | fail | untested - {revision or diff} - {evidence}

## Multi-angle review findings

<!-- Synthesized & deduplicated across Lens A (bug/safety), Lens B (reuse/simplicity &
     coding standards), and Lens C (efficiency). Write "None" when clean. -->
- [{bug/safety | standards | reuse/simplicity | efficiency}] `{path}:{line}` - {finding}

## Plan gaps

<!-- Acceptance steps that cannot be verified as written. Reference the acceptance number. -->
- {n}. {step} - {why}

## Verdict

{pass / fail} - {on pass: hand review summary + wrap-up preview to human for local confirmation; on fail: return to Implement or Plan}

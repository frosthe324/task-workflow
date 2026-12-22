---
type: review
tags: []
---

# {Task title} Review

> Produced by the verify phase (`references/verify-phase.md`). Artifact: `review.md`.
> Strictly overwrite-in-place for the latest completed Verify round only (no `# Historical`
> or per-round H2 stacks). Write candidate `Revision`, verdict/destination,
> blockers/affected ACs, and key evidence to `journal.md` `## Log` FIRST, then overwrite
> `review.md`.

<!-- Exact candidate SHA (or working diff summary when uncommitted), matching journal Round,
     scope, and actual dispatch mode + covered lenses. Note: `delta` is NOT `degraded`. -->
Revision: {candidate SHA | exact working diff}
Round: {N}
Review scope: {full | delta}
Dispatch: {unified | 3 parallel | 3 sequential | delta | degraded} ({covered lenses, e.g. A+B+C})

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

<!-- Derive Verify failure streak from journal.md ## Log: reset to 0 only on Verify pass;
     environment blocks neither increment nor reset; Implement inner loops & resumes do not count. -->
- Result: {pass | fail}
- Next: {human confirmation | return to Implement | return to Plan | environment blocked | circuit breaker pause}
- Verify failure streak: {N} (auto-rework cap: 3)

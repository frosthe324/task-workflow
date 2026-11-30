# {Task title} Review

> Produced by the verify phase (`references/verify-phase.md`). Artifact: `review.md`.

<!-- Exact candidate SHA, or exact working diff summary when uncommitted. -->
Revision: {candidate SHA | exact working diff}

## Acceptance steps

<!-- One line per acceptance step in plan.md, keyed by its number. -->
- [ ] {n}. {step} - pass | fail | untested - <evidence>

## Engineering checks

<!-- One line per named check - project-declared or plan-named. Missing or failing
     required checks block Wrap-up/Submit; advisory results never replace acceptance verdicts. -->
- {check name} - required | advisory - pass | fail | untested - {revision or diff} - {evidence}

## Code issues

- {path}:{line} - {issue}

## Plan gaps

<!-- Acceptance steps that cannot be verified as written. Reference the acceptance number. -->
- {n}. {step} - {why}

## Verdict

{pass / fail} - {on pass: hand review summary + wrap-up preview to human for local confirmation; on fail: return to Plan or Execute}

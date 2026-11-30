# {Task title} Review

> Produced by the verify phase. Artifact: `review.md`.

<!-- One header line: the exact candidate SHA, or the exact working diff when nothing is
     committed yet. It applies to every acceptance verdict; engineering rows keep their
     own per-check scope. -->
Revision: {candidate SHA | exact working diff}

## Acceptance steps

<!-- One line per acceptance step in plan.md, keyed by its number. -->
- [ ] {n}. {step} - pass | fail | untested - {evidence}

## Engineering checks

<!-- One line per named check - project-declared or plan-named - keyed by its recorded
     name. Separate from the acceptance verdicts: a required check that is missing or
     untested blocks; an advisory result never replaces an acceptance verdict. Leave empty
     only when neither the project nor the plan contributes an applicable check. -->
- {check name} - required | advisory - pass | fail | untested - {revision or exact diff} - {evidence}

## Code issues

- {path}:{line} - {issue}

## Plan gaps

<!-- Acceptance steps that cannot be verified as written. A gap is a plan defect.
     Reference the acceptance number. -->
- {n}. {step} - {why}

## Verdict

{pass / fail} - {on failure: return to Plan (acceptance criteria wrong) or Execute (code wrong)}

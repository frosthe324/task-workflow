---
type: journal
tags: []
---

# {Task title} Journal

> The coordinator's live record and the resume anchor.
> Read `## Status` to find where the task is.
> Wrong directions and detours get written too - detours are often the most valuable case.

## Status

- Phase: {Plan | Implement | Verify | Wrap-up | Submit | In Review}
- Round: {N}
- Complexity: {L1 | L2 | L3 | L4 | pending}
- MR: {draft MR URL once submitted, or -}

## Decisions

<!-- Initial complexity assessment rationale, any complexity re-rating (escalation/de-escalation),
     settled clarifications, and architectural trade-offs, chronological. -->
- {yyyy-MM-dd} {decision} - {reason}

## Findings

<!-- Prepare intake + aligned baseline summary, shared coding-standards list (sources + key rules by touched language), explorer codebase findings, and L3 spec/risk critique notes. -->
{...}

## Pending verification / decisions

<!-- Keep current throughout the task; never lose this list. Reconciled by handoff notes. -->
- [ ] {pending verification: what to verify, how, where it is stuck}
- [ ] {pending decision}

## Log

<!-- Append-only, one block per round. Prose follows the writing style in SKILL.md.
     One point per item: conclusion first, then reason or evidence. Cite task IDs (T1)
     and acceptance numbers instead of restating the plan or replaying dialogue. Keep
     exact commands, decisive outputs, test evidence, and pending items; omit full dumps.
     Record Re-entry and Dispatched accurately so Verify can render assets/task-summary.md. -->
### {yyyy-MM-dd} Round {N} — {Plan | Implement | Verify}

- Re-entry: {none | from <phase> — <reason>}
- Dispatched: {none | <role> x<count> (model: <known model or host-default>)[, degraded]}
- Summary: {what was done this round; tests run and their results; divergence from the plan}

## handoff notes

<!-- Written before a session ends with the task unfinished. See references/handoff-notes.md. -->

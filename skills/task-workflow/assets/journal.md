---
type: journal
tags: []
---

# {Task title} Journal

> The coordinator's live record and the resume anchor.
> Top 3 sections (`## Status`, `## Pending verification / decisions`, `## handoff notes`)
> are the Resume hot zone; `## Log` at the bottom is the append-only audit trail.

## Status

<!-- Authoritative current Phase, monotonic global Round (no parallel round axes),
     Complexity, and MR. MUST stay in sync whenever ## Log or ## handoff notes updates. -->
- Phase: {Plan | Implement | Verify | Wrap-up | Submit | In Review}
- Round: {N}
- Complexity: {L1 | L2 | L3 | L4 | pending}
- MR: {draft MR URL once submitted, or -}

## Pending verification / decisions

<!-- Open items only; remove when closed (decisions move to ## Decisions, verification
     results to ## Log). Never lose this list; handoff notes reference it, never copy it. -->
- [ ] {pending verification: what to verify, how, where it is stuck}
- [ ] {pending decision}

## handoff notes

<!-- Strictly overwrite-in-place before an unfinished session ends (keep only the single
     latest handoff; never append historical handoff blocks). Reference ## Pending
     verification / decisions instead of copying pending lists, test matrices, or full
     file tables. Stale handoffs never override ## Status or live workspace state.
     See references/handoff-notes.md. -->

## Decisions

<!-- Settled choices that alter subsequent work (complexity rationale/re-ratings,
     settled clarifications, architecture trade-offs). Note superseded entries on
     reversal; omit Q&A transcripts or copied 5-indicator tables (plan.md owns those). -->
- {yyyy-MM-dd} {decision} - {reason}

## Findings

<!-- Still-valid facts and path:line evidence anchors only (Prepare intake, baseline,
     shared coding-standards list, synthesized explorer findings, L3 critique notes).
     Update when invalidated; keep detours/refutations in ## Log; never dump raw
     explorer transcripts. -->
{...}

## Log

<!-- Append-only at the bottom, one block per round. Prose follows SKILL.md writing style.
     Record round, re-entry, dispatch, actions, detours, commands, exit codes, decisive
     3-5 line outputs, and relative evidence links (attachments/...) - never full stdout
     dumps. Cite task IDs (T1) and acceptance numbers instead of restating plan.md. -->
### {yyyy-MM-dd} Round {N} — {Plan | Implement | Verify}

- Re-entry: {none | from <phase> — <reason>}
- Dispatched: {none | <role> x<count> (model: <known model or host-default>)[, degraded]}
- Summary: {actions, detours, commands + exit codes + decisive 3-5 line outputs, relative evidence links}

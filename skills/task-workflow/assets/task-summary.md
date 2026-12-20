# Task Brief: {task-id} {Task title}

<!-- Terminal-only confirmation brief rendered at Verify -> Human Confirm
     (before entering Wrap-up & Submit). Do NOT write this file into
     `.agent/tasks/{task}/`; pull all facts from `plan.md`, `journal.md`,
     `review.md`, and live `git` state. Never fabricate unknown fields. -->

## Overview

| Field | Value |
|---|---|
| Task | `{task-id}` — {Task title} ({source URL/ID or local kanban}) |
| Project | `{repo / project name}` |
| Branch | `{task-branch}` (base: `{base-branch}` @ `{short-sha}`) |
| Complexity | `{L1 | L2 | L3}` ({initial -> final if re-rated, e.g. `L4 -> L3`; 1-line rationale}) |

## Team & Dispatches

<!-- Aggregate from `journal.md` `## Log`. Fill `Model` only when explicitly
     passed or exposed by the host; otherwise write `host-default` / `unknown`. -->
| Role | Runs | Model | Notes |
|---|---|---|---|
| coordinator | 1 | {known model or host-default} | main agent |
| explorer | {count} | {known model or host-default} | {e.g. codebase scan / L3 risk critique, or -} |
| implementer | {count} | {known model or host-default} | {e.g. waves / degraded if fallback, or -} |
| reviewer | {count} | {known model or host-default} | {unified 3-lens / 3 parallel / 3 sequential / degraded} |

## Key Changes

- {component / T1..Tn concise bullets}
- Diff scope: `{N files changed, +X / -Y}`

## Verification

- Acceptance steps: `{pass}/{total}` (`review.md` Verdict: `pass`)
- Engineering checks: {channel -> pass/not configured/advisory summary}
- Multi-angle review: {clean / findings resolved}
- Local verification hint: {how the human can quickly verify locally}

## Architecture & Key Decisions

<!-- Distilled from `journal.md` `## Decisions`. Write "None" if routine. -->
- {decision} — {reason} {(ADR candidate: yes/no)}

## Re-entries (Rework)

- Count: `{0 | N}`
<!-- List each re-entry from `journal.md` `## Log` when Count > 0; omit list when 0. -->
- Round {k} -> {Plan | Implement}: {concise reason}

## Proposed Wrap-up & Submit

<!-- Omit empty exits completely - never render "None" or "Not applicable" rows.
     Include only the applicable lines below for this task. -->
- Route 0 follow-up (`.agent/kanban.md`, `local-only`): {cross-scope lint/CI hardening item}
- `.agent/lessons/`: {Clear keep lesson(s)}
- `.agent/architecture/` *(opt-in)*: {ADR / view create / `Scope & Anchors` drift update}
- Borderline - human call: {item + 1-line pros/cons}
- `CHANGELOG.md`: {update summary}
- Submit target: commit on `{task-branch}` -> {push + Draft MR to `{base-branch}` | local-only}, status `WIP -> In Review`

> Confirm to proceed with **Wrap-up & Submit**, or specify adjustments.
> Confirming delivery only runs listed default items and skips unnamed opt-in items (`.agent/architecture/` ADRs/views and tracked project doc writes require explicit opt-in).

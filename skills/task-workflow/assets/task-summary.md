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

<!-- Populate every column (`Runs`, `Model`, `Notes`) strictly from `journal.md`
     `## Log`. Never infer or invent a run count, model ID, or phase not
     recorded in `journal.md` — write `unrecorded` / `host-default` when absent. -->
| Role | Runs | Model | Notes |
|---|---|---|---|
| coordinator | {count in journal.md, or unrecorded} | {recorded in journal.md, or unrecorded / host-default} | {main agent; only list phases recorded in journal.md} |
| explorer | {count} | {recorded in journal.md, or unrecorded / host-default} | {e.g. codebase scan / L3 risk critique, or -} |
| implementer | {count} | {recorded in journal.md, or unrecorded / host-default} | {e.g. waves / degraded if fallback, or -} |
| reviewer | {count} | {recorded in journal.md, or unrecorded / host-default} | {unified 3-lens / 3 parallel / 3 sequential / degraded} |

## Key Changes

- {component / T1..Tn concise bullets}
- Diff scope: `{N files changed, +X / -Y}`

## Verification

- Acceptance steps: `{pass}/{total}` (`review.md` Verdict: `pass`)
- Regression evidence: `{command}: {pre-fix failing count/result} -> {post-fix passing result}` *(include for behavioral fixes; omit if N/A — surface directly in this terminal summary, never hide only in `journal.md`)*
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

<!-- Omit empty optional exits (Route 0, opt-in architecture, CHANGELOG)
     completely. Always surface knowledge triage: list applicable **Clear keep**
     / **Borderline - human call** items, or state `- Knowledge triage: no Clear
     keep or Borderline candidates` when none exist. Drop `Clear drop` items
     silently (never list them here or log them in `journal.md`). -->
- Route 0 follow-up (`.agent/kanban.md`, `local-only`): {cross-scope lint/CI hardening item}
- **Clear keep** (`.agent/lessons/`): {qualified lesson(s)}
- **Clear keep** (`.agent/architecture/`, *opt-in*): {ADR / view create / `Scope & Anchors` drift update}
- **Borderline - human call**: {item + 1-line pros/cons}
- Knowledge triage: no Clear keep or Borderline candidates *(only when neither line above applies)*
- `CHANGELOG.md`: {update summary}
- Submit target: commit on `{task-branch}` -> {push + Draft MR to `{base-branch}` | local-only}, status `WIP -> In Review`

> Confirm to proceed with **Wrap-up & Submit**, or specify adjustments.
> Confirming delivery only runs listed default items and skips unnamed opt-in items (`.agent/architecture/` ADRs/views and tracked project doc writes require explicit opt-in).

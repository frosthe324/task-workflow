---
name: handoff
description: Produce a handoff letter for the next agent session when the current session is about to end before the task is finished. Reads the task journal, establishes a baseline, and writes `handoff.md` with eight sections covering what was done, what went wrong, verification status, and directions for continuation. Use when the user says "handoff", "I need to stop", "session is ending", or the session is about to be interrupted with the task unfinished. **Do not use at task completion** — that is `wrap-up`'s job.
---

# Handoff Letter

When a session is about to end before the task is finished, produce a `handoff.md` so the next agent can pick up where this session left off.

A task lives in `.agent/tasks/{jira-id title}/` (or `{yyyy-MM-dd title}` when there is no Jira), with three files:

- `plan.md` - plan, change list, verification approach.
- `journal.md` - process draft: raw observations, failed attempts, pending data, detours. Maintains a **"Pending verification / decisions" list** at the end — it is the source for the handoff's "Unverified" section, and the two must reconcile.
- `handoff.md` - the handoff letter, produced by this skill.

## When to use

- ✅ The session is about to be interrupted with the task unfinished.
- ✅ The user says "handoff", "I need to stop", "save progress".
- ❌ The task is finished and validated → use `wrap-up` instead.
- ❌ Mid-task, you hit something worth recording → append to `journal.md`; do not start handoff.

## When the input is substandard

The input is `journal.md`. But mid-task journaling relies on discipline, so **it being sparse or absent is common**, not exceptional. In that case **do not backfill**:

| Journal state       | What to do                                                      |
| --------------------- | ------------------------------------------------------------- |
| Content complete      | Run the full checklist                                        |
| **Sparse / absent**   | Write `handoff.md` from what is available (VCS history, `plan.md`). Note explicitly in the handoff that "this round left insufficient process records", so the next agent knows where the gap is. |

**Why not "backfill the journal first, then write handoff"**: backfilling is writing from memory, and the entire point of "read the journal" is that recall cannot produce those details. A backfilled journal is a seemingly complete but actually distorted input — the handoff built on it carries the same distortion.

⚠️ **Sparse journal is not ignoring everything.** The "Baseline" and "What was done" sections of `handoff.md` can be based on VCS history / `plan.md` execution records — that is necessary input, so use them. What sparse journal cuts is **the "What I got wrong" and "Unverified" sections** — without process evidence, these sections are thinner, and that gap must be noted explicitly.

---

## Handoff checklist

### 1. Establish baseline

```bash
git log --oneline -5 && git status --short      # non-git repos: skip and note current VCS state.
```

**Not skippable, and do not substitute the snapshot from session start** — that one is not real-time. The baseline anchors the handoff: the next agent reads it first and must be able to verify it still holds.

### 2. Read the entire `journal.md`

Do not summarize from memory. The details (concrete numbers, versions, symptom sequences) are exactly what gives the next agent the context to continue, **and recall cannot reproduce them**.

### 3. Write `handoff.md`

See the template below.

⚠️ **Reconcile the "Unverified" section against the journal's "Pending verification / decisions" list.** That list is the source for this section, and **`journal.md` is not committed** — miss one item, and that information dies with this machine, nowhere to recover it. This is the one place in the whole flow where a miss is a permanent loss.

---

## `handoff.md` template

**Cover at least these eight sections.** Trim by task nature, but **the "Unverified" subsection of section 4 is not allowed to be skipped.**

1. **Baseline** - date, branch, latest commit, whether the worktree has uncommitted changes. Open by reminding the next agent to **establish their own baseline**: the user may work on the same branch and may discard an entire round of agent changes.
2. **What was done** - conclusion first; use a table for which files changed. **Places deliberately left untouched must also be noted** — otherwise the next agent will "fix" what was an intentional omission from the previous round's trade-off.
3. **What I got wrong** - if anything went wrong: item by item, what was wrong, why it was wrong, what was salvaged. If the session went smoothly, write "Nothing significant." When present, this section is **more valuable** than "What was done": the next agent avoids the same pit. If a hard constraint was violated, write explicitly "I violated this round; don't copy me."
4. **Verification status** - two subsections:
   - "Verified": what was verified, how, and what the evidence is.
   - "**Unverified, must be passed on as-is**" ⚠️ **not skippable** - unverified items are **payload that must be forwarded**, not optional notes. For each: what to verify, how, where it is stuck.

   ⚠️ **After writing, reconcile item by item against the "Pending verification / decisions" list in `journal.md`.** That list is the source for this section, and **`journal.md` is not committed** — miss one item, and that information dies with this machine, nowhere to recover it. This is the one place in the whole flow where a miss is a permanent loss.
5. **Closed; do not revisit** - prevent the next agent from re-deriving already-rejected directions; attach the rejection reason.
6. **If I could continue, directions I would take** - sorted by cost-effectiveness, with reasoning for the ordering.
7. **What I am unsure about** - including things like "I never actually measured the cost of this decision." Honest uncertainty is more useful than feigned certainty.
8. **Do not do** - project hard constraints + pitfalls hit this round.

After writing, self-check: **can the next agent start work without asking me?** If not, something is missing.

---

## Related files

- [`.agent/AGENTS.md`](/.agent/AGENTS.md) - project knowledge map. New projects can copy the skeleton from `~/.agents/agent-workflow/templates/AGENTS.md`.
- [`wrap-up` skill](wrap-up) - **task completion orchestrator.** When the task is finished and validated, use `wrap-up` instead. `wrap-up` triages into memory + user-profile and archives; it does not produce a handoff.
- [`memory-curation` skill](memory-curation) - project memory store; not involved in handoff but consulted at task completion.
- `.agent/tasks/{task}/journal.md` - the process draft read by this skill; this skill's **input**.
- `.agent/tasks/{task}/plan.md` - plan and execution records; supplementary input for "What was done".


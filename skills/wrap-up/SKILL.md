---
name: wrap-up
description: Task completion orchestration - read the task journal, triage experience into project memory and user-profile, archive the task directory, and update the kanban board. Use when the user says "wrap up", "close out this task", "this task is done", "summarize this round", or when a task (`.agent/tasks/{jira-id title}/`) is validated and finished. It delegates to `memory-curation` for case writing and `user-profile` for profile updates. **Do not use mid-task** - mid-task raw observations are appended to `journal.md`. **Do not use for session interruption** - that is `handoff`'s job.
---

# Task Wrap-up

When a task is validated and finished, distill worth-noting information from the task journal into long-term homes, then archive the directory and update the kanban board.

A task lives in `.agent/tasks/{jira-id title}/` (or `{yyyy-MM-dd title}` when there is no Jira), with three files:

- `plan.md` - plan, change list, verification approach, and where execution diverged from plan (append rounds in place).
- `journal.md` - process draft: raw observations, failed attempts, pending data, detours.
- `handoff.md` - produced by `handoff` skill if a session was interrupted mid-task; otherwise may not exist.

**Wrap-up = triage what accumulated in `journal.md` into long-term homes, then archive + update kanban.**

- Reusable cross-task experience and decisions go to the project memory store → use the `memory-curation` skill.
- User-related but project-agnostic preferences and habits go to `~/.agents/user-profile.md` → use the `user-profile` skill.

## When to use

- ✅ The task has truly closed: delivery is done, the user says "wrap up", or it is time to switch to something else.
- ❌ The session is about to be interrupted with the task unfinished → use `handoff` instead.
- ❌ Mid-task, you hit something worth recording → append to `journal.md`; do not start wrap-up.
- ❌ You only want to write a single case, or retrieve a prior judgment → use `memory-curation` directly; no need for the full orchestration.
- ❌ **This round accomplished nothing real** (only discussion, or all changes were reverted) → do not run the flow. Forcing it produces cases with no evidence backing, which is worse than not writing — they enter the index and get treated as judgments by people in the future.

## When the input is substandard

The input is `journal.md`. But mid-task journaling relies on discipline, so **it being sparse or absent is common**, not exceptional. In that case **do not backfill**:

| Journal state       | What to do                                                      |
| --------------------- | ------------------------------------------------------------- |
| Content complete      | Run the full checklist                                        |
| **Sparse / absent**   | Skip triage and cases. Archive only. Note in the task that "this round left insufficient process records". |

**Why not "backfill the journal first, then wrap up"**: backfilling is writing from memory, and the entire point of "read the journal" is that recall cannot produce those details. A backfilled journal is a seemingly complete but actually distorted input — distilling judgments from it produces **cases with fake backing evidence**, which is more dangerous than having none.

## Why only consolidate at wrap-up

**Batch review is what reveals relationships.** The "differences are information" idea in `memory-curation`'s "Don't merge cases" is the flip side of the same thing: several cases that look duplicate are actually progressive failure modes whose value lies at their boundaries. That relationship is only visible when the whole task's observations are spread out — writing case-by-case in the moment tends to produce correct-but-empty judgments like "verify before concluding".

So mid-task, when you hit something, append the raw observation to `journal.md`: the symptom, the numbers, what you tried, what you were thinking. **Do not judge whether it qualifies for memory** — that is a wrap-up task. Wrong directions and detours **get written too** — detours are often the most valuable case.

---

## Wrap-up checklist

### 1. Establish baseline

```bash
git log --oneline -5 && git status --short      # non-git repos: skip and note current VCS state.
```

**Not skippable, and do not substitute the snapshot from session start** — that one is not real-time. The reason surfaces in the "write memory case" step: the `.agent/` tracking line **cuts across the same set of collaboration documents**. `memory/` is typically tracked and **varies with the branch**, while `handoff.md` may be untracked and **does not vary with the branch**. Standing on an unmerged-branch baseline, the two can mismatch into **phantom absences**.

### 2. Read the entire `journal.md`

Do not summarize from memory. The details (concrete numbers, versions, symptom sequences) are exactly what gives a judgment its bite, **and recall cannot reproduce them**.

### 3. Triage item by item

| What is in the journal                                  | Where it goes                                            |
| ------------------------------------------------------- | ------------------------------------------------------- |
| Reusable cross-task judgments, key trade-offs, methods   | `.agent/memory/` case → "Write memory case"           |
| User-related but project-agnostic preferences and habits | `~/.agents/user-profile.md` → "Update user-profile"   |
| Temporary conventions that only hold for this task       | Leave in journal; ignore                                |
| Code structure, which files changed, what VCS can tell  | Nowhere - the repo remembers itself                     |

When unsure, ask: **three months from now, in a similar situation, will this change my first action?** If not, don't write it.

#### For case candidates, dedup first

**Search `MEMORY.md` for keywords of each candidate**, checking for same-shaped judgments. Three outcomes, three dispositions:

| What you find                      | What to do                                                                                                                                                |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nothing                            | Write normally. But **think about why nothing is there** — if this is a recurring mistake, "not in the index" may itself be the root cause.            |
| A judgment, but no case            | An **orphan judgment**, violating "judgment and evidence must land in both layers". Write the case and go back to flesh out the judgment.              |
| An adjacent but different judgment  | **Do not merge** (see `memory-curation`'s "differences are information"). In the new case, spell out the boundary between the two.                      |

The cost of skipping dedup is duplicate cases, and "same root cause recorded twice" is one of the four situations a health check must cut — **a missed step upstream costs an order of magnitude more downstream, where the quarterly health check has to catch it.**

#### Qualified but only one instance: suppress it

A judgment's persuasiveness comes from instance count. **With only one instance, keep it in journal; open a case only when a second real instance appears.** ⚠️ The suppressed judgment must be noted somewhere permanent — if `handoff.md` exists (from a prior session interruption), write it there; otherwise note it in `plan.md`'s execution log, so the next agent knows one is already banked.

Judging "is it the same mechanism" must be strict: two things that look alike but have different causes are two candidates each with one instance, not one judgment with two instances.

### 4. Write memory case — delegate to `memory-curation`

**Invoke the `memory-curation` skill** (via the host agent's skill-invocation mechanism; if that is unavailable, read its SKILL.md and follow it). What matters is its rules, not the invocation form. Write the case per its format, update the `MEMORY.md` index in the same batch, and run its "Self-check" to confirm both directions are clean.

⚠️ **Do not duplicate its rules in this file.** Write format, admission threshold, "don't merge cases by default", and health-check triggers all live in that skill; repeating them here creates a second source of truth.

### 5. Update `user-profile` — delegate to `user-profile`

**Invoke the `user-profile` skill** to update `~/.agents/user-profile.md` with user-related, project-agnostic preferences and habits observed this round. Project-specific collaboration conventions do not go here — write a memory case.

### 6. Archive

```bash
mv ".agent/tasks/{task}" ".agent/tasks/completed/{task}"
```

Completion state is expressed by **directory location**, not by a status line in a file header. `ls .agent/tasks/` lists exactly the in-progress tasks (the `completed/` subdirectory holds archived ones, visually separated).

⚠️ **After moving, check whether any other file points at this task directory** — the path gains a `completed/` segment, invalidating all old references:

```bash
rg -n "tasks/{task}" --type md . | rg -v "tasks/completed/"
```

### 7. Update kanban + completed index

The kanban board (`.agent/kanban.md`) and completed index (`.agent/tasks/completed/index.md`) track project work status. Update both at archive time:

1. **Remove** the task entry from the WIP section in `.agent/kanban.md`.
2. **Add** the task to the top of the Completed (recent 5) section in `.agent/kanban.md`:
   ```
   - [x] {jira-id} {title} — {yyyy-MM-dd}
   ```
3. **Trim** the Completed section to 5 entries. If an entry falls off, it is already in the index — do not lose it.
4. **Add** the task to `.agent/tasks/completed/index.md`:
   ```
   - [x] {jira-id} {title} — {yyyy-MM-dd} — `completed/{jira-id title}/`
   ```

If the task was not tracked in kanban (e.g., user-created without a kanban entry), skip the kanban update but still add to the index.

---

## Related files

- [`.agent/AGENTS.md`](/.agent/AGENTS.md) - project knowledge map; the positioning of the task system and the three-file division. New projects can copy the skeleton from `~/.agents/agent-workflow/templates/AGENTS.md`.
- [`.agent/kanban.md`](/.agent/kanban.md) - project kanban board; updated at task start (Backlog → WIP) and at wrap-up (WIP → Completed).
- [`.agent/tasks/completed/index.md`](/.agent/tasks/completed/index.md) - full completed-task history; appended at wrap-up.
- [`memory-curation` skill](memory-curation) - the delegate for the "write memory case" step.
- [`user-profile` skill](user-profile) - the delegate for the "update user profile" step.
- [`handoff` skill](handoff) - **session interruption handler.** Produces `handoff.md` when the session ends before the task is finished. Not invoked by wrap-up; independent.
- `~/.agents/user-profile.md` - global user profile; read before starting a task.
- `.agent/tasks/{task}/journal.md` - the process draft read during wrap-up; this skill's **input**.

# Wrap-up Phase

Distill what the task produced into long-term homes, then archive it.

Inputs: `plan.md`, `journal.md`, `review.md`. Outputs: memory cases + index updates,
profile updates when `.agent/AGENTS.md` declares a profile, the task moved to
`completed/`, and board + completed-index updates.

## Checklist

### 1. Establish baseline

    git log --oneline -5 && git status --short     # non-git: note the VCS state

Not skippable, and not the snapshot from session start - that one is not real-time.

### 2. Read `journal.md` in full

Do not summarize from memory. The concrete details (numbers, versions, symptom
sequences) are what give a judgment its bite, and recall cannot reproduce them.

### 3. Triage item by item

| What is in the journal | Where it goes |
|---|---|
| Reusable cross-task judgments, trade-offs, methods | `.agent/memory/` case -> `references/knowledge.md` |
| User-related, project-agnostic preferences | the user profile (path declared in `.agent/AGENTS.md`) -> `references/user-profile.md` |
| Temporary conventions, only this task | Leave in the journal |
| Code structure, changed files, VCS history | Nowhere - the repo remembers itself |

Ask: three months from now, in a similar situation, will this change the first
action? If not, don't write it.

For case candidates, dedup against `MEMORY.md` first, and suppress single-instance
judgments (keep them in the journal) - rules in `references/knowledge.md`.

### 4. Write memory case -> `references/knowledge.md`

Follow that reference's write format, update `MEMORY.md` in the same batch, and run
its self-check to confirm both layers are in sync.

### 5. Update the user profile -> `references/user-profile.md`

Only when `.agent/AGENTS.md` declares a profile path. An undeclared or still
placeholder path: skip this step cleanly and note the skip in the journal - never
create a profile file, never guess a location, and never block the archive on it.

### 6. Archive

    mv ".agent/tasks/{task}" ".agent/tasks/completed/{task}"

Completion is a directory location, not a status line. After moving, check for
references to the old path:

    rg -n "tasks/{task}" --type md . | rg -v "tasks/completed/"

### 7. Update the board + completed index

1. Remove the task from `In Review` (or `WIP`) in `.agent/kanban.md`.
2. Add it to the top of the Completed section: `- [x] {jira-id} {title} - {yyyy-MM-dd}`.
3. Trim Completed to 5 entries; the completed index holds the rest.
4. Append to `.agent/tasks/completed/index.md`:
   `- [x] {jira-id} {title} - {yyyy-MM-dd} - `completed/{jira-id title}/``

If the task was never on the board, skip the board update but still update the index.

### When the journal is sparse

Do not backfill. A backfilled journal is a seemingly complete but distorted input;
distilling from it produces cases with fake evidence. Skip triage and cases, archive
only, and note that the round left insufficient process records.

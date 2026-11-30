# Wrap-up Phase

Session closeout executed as a dedicated step **immediately after the human confirms
the verified implementation locally** - while full task context, debugging detours,
and architectural trade-offs are still fresh in the session.

Wrap-up distills project-local knowledge (`.agent/memory/`, in-repo ADRs, optional user
profile), prepares `CHANGELOG.md`, and hands directly into **Submit**
(`references/submit-phase.md`) to commit, create the Draft MR, and transition task
status (`WIP` -> `In Review`).

Inputs: `plan.md`, `journal.md`, `review.md`, and the human's confirmation (including
any adjustments to proposed lessons, ADRs, changelog, or delivery mode).

## Entry conditions

Enter Wrap-up **only** when:
1. Verify has passed (`review.md` verdict `pass`, all `required` checks `pass`), **and**
2. The human has reviewed the coordinator's summary / local workspace and confirmed
   closeout.

Never run Wrap-up when ending a session mid-task with unfinished work - write
`## handoff notes` (`references/handoff-notes.md`) instead.

## Step-by-step closeout

### 1. Real-time workspace & delta check

Run a live check (never rely on an earlier snapshot):

```bash
git status --short && git diff --stat
```

Compare the working tree against the candidate revision verified in `review.md`:
- **Unchanged source/test files**: proceed directly to Step 2.
- **Human made local code/test edits during review**: run a quick delta Verify on the
  modified files and affected `required` checks first (`references/verify-phase.md`),
  update `review.md` + `journal.md`, and only proceed if checks remain green.
- **During Wrap-up itself**: do **not** modify production or test code. Wrap-up writes
  only closeout artifacts (`.agent/memory/`, user profile, approved in-repo ADR,
  `CHANGELOG.md`, and `.agent/` task/board records).

### 2. Read `journal.md` in full & triage knowledge (project-local)

Read `journal.md` end to end so concrete versions, symptoms, failed hypotheses, and
trade-offs are preserved accurately. Triage every candidate item into **project-local**
homes only (do **not** write to external wikis, Confluence, or external knowledge bases):

| Observation in `journal.md` | Target home | Rule |
|---|---|---|
| Reusable cross-task pitfalls, trade-offs, debugging judgments | `.agent/memory/` case + `MEMORY.md` index | Follow `references/knowledge.md` (3-month first-action test, dedup against `MEMORY.md`, single-instance suppression where applicable, bidirectional link self-check) |
| Durable architectural decision or significant design trade-off | Project-local ADR file (e.g., `docs/adr/` as declared in `.agent/AGENTS.md`, or `.agent/adr/` if tracked locally) | Write only when a genuine architectural decision occurred and the human approved the ADR candidate (in the Verify summary preview or explicitly here) |
| User-specific, project-agnostic collaboration preferences | User profile at path declared in `.agent/AGENTS.md` | Follow `references/user-profile.md`; skip cleanly if undeclared or placeholder |
| Task-only temporary context or detours | Keep in `journal.md` | No promotion needed |
| File lists, routine code structure, git history | Nowhere | The repository already records it |

If `journal.md` is sparse (e.g., a trivial `L1` fix with no non-obvious lessons or
architectural trade-offs), skip memory/ADR writes cleanly rather than fabricating
empty truisms. Never backfill fake evidence into `journal.md`.

### 3. Update `CHANGELOG.md` (when applicable)

If the project maintains a `CHANGELOG.md` (or `.agent/AGENTS.md` / the human calls for
changelog maintenance) and this task introduces a notable change not yet recorded in
`CHANGELOG.md`, add a concise entry under `[Unreleased]` (or the project's established
heading/format) following the repository's existing changelog style.

### 4. Hand off immediately to Submit (`references/submit-phase.md`)

With lessons, ADRs, and `CHANGELOG.md` ready on disk, execute **Submit** in the same
closeout turn to:
1. Commit the verified source changes together with `CHANGELOG.md` and versioned in-repo
   docs/ADRs (and `.agent/memory/` when git-tracked by the project);
2. Push the task branch and open a **Draft MR** (unless the human requested a
   local-only commit);
3. Transition task status from `WIP` / `In Progress` -> **`In Review`** on both
   `.agent/kanban.md` and the external project/task source (or archive immediately to
   `Completed` if the human confirmed a local/direct closeout with no MR).

---

## Post-Review Archive (once merged, or on direct closeout)

While a Draft MR is open in `In Review`, keep `.agent/tasks/{task}/` in place (with
`journal.md` `## Status` set to `In Review` and recording the MR link) so any follow-up
review revisions can resume seamlessly without un-archiving.

Run this lightweight archive step **immediately** when there is no MR review cycle
(human requested direct local completion), **when the human reports the MR merged**, or
**passively during a later task's Prepare** when the task's commit/branch is observed
merged into mainline:

1. Move the task directory into the archive:

   ```bash
   mv ".agent/tasks/{task}" ".agent/tasks/completed/{task}"
   ```

2. Check for dangling references to the old path:

   ```bash
   rg -n "tasks/{task}" --type md .agent/ | rg -v "tasks/completed/"
   ```

3. Update `.agent/kanban.md` and `.agent/tasks/completed/index.md`:
   - Remove the task from `In Review` (or `WIP`).
   - Prepend `- [x] {task-id} {title} — {yyyy-MM-dd}` to `## Completed` and trim that
     section to the 5 most recent items.
   - Append `- [x] {task-id} {title} — {yyyy-MM-dd} — \`completed/{task}/\`` to
     `.agent/tasks/completed/index.md`.
   - If an external tracker still shows `In Review` and the human authorized closing it
     upon merge, transition it to the tracker's done/closed state.

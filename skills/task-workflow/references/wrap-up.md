# Wrap-up Phase

Session closeout executed as a dedicated step **immediately after the human confirms
the verified implementation locally** - while task context, debugging detours, and
architectural trade-offs are still fresh.

Wrap-up distills project-local knowledge (`.agent/lessons/`, approved
`.agent/architecture/` or mapped architecture/ADR paths), prepares `CHANGELOG.md`, and
hands directly into **Submit** (`references/submit-phase.md`).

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
- **Unchanged source/test files**: proceed to Step 2.
- **Human made local code/test edits during review**: run a quick delta Verify on the
  modified files and affected `required` checks first (`references/verify-phase.md`),
  update `review.md` + `journal.md`, and only proceed if checks stay green.
- **During Wrap-up itself**: do **not** modify production or test code. Wrap-up writes
  only closeout artifacts (`.agent/lessons/`, approved `.agent/architecture/` or mapped
  ADR/view docs, `CHANGELOG.md`, `.agent/` task/board records).

### 2. Read `journal.md` in full & triage knowledge (project-local)

Read `journal.md` end to end so concrete versions, symptoms, failed hypotheses, and
trade-offs are preserved accurately. Triage every candidate item into **project-local**
homes only (do **not** write to external wikis, Confluence, or external knowledge bases):

| Observation in `journal.md` | Target home | Rule |
|---|---|---|
| **Route 0**: missing regression guard for an approved AC | Re-enter **Implement + Verify** | Stop Wrap-up and add the missing regression test before delivery; never defer approved-AC proof to backlog |
| **Route 0**: cross-scope lint / CI / tooling hardening | `.agent/kanban.md` Backlog (`local-only`) | Default-allow as a local backlog follow-up; do not widen current task code during Wrap-up |
| Reusable cross-task pitfalls, trade-offs, debugging judgments | `.agent/lessons/cases/` + `LESSONS.md` | Per `references/knowledge.md`: zero legislative authority, 3-month first-action test, dedup against `LESSONS.md` **and** read-only legacy `.agent/memory/MEMORY.md` (if present), bidirectional self-check |
| Durable architectural decision, topic view, or `Scope & Anchors` drift | `.agent/architecture/` (or `## Overrides of task-workflow` mapped path) | **Explicit human opt-in required.** Follow `references/knowledge.md` (same-batch projection on `status: stable` ADRs only, deterministic view triggers, `Scope & Anchors` drift refresh) |
| Task-only temporary context or detours | Keep in `journal.md` | No promotion |
| File lists, routine code structure, git history | Nowhere | The repository already records it |

If `journal.md` is sparse (e.g. a trivial `L1` fix), skip lesson/architecture writes
cleanly rather than fabricating empty truisms. Never backfill fake evidence into
`journal.md`.

**Read-only legacy `.agent/memory/` dedup probe.** Before writing lessons (including
resumed Wrap-up runs that skipped Prepare, and even when `.agent/lessons/` already
exists), if `.agent/memory/MEMORY.md` is present, read it **read-only** for dedup;
write new lessons strictly to `.agent/lessons/` and never modify `.agent/memory/`
(details in `references/knowledge.md`).

**Explicit opt-in & live `Scope & Anchors` drift gate.** Confirming delivery alone
executes listed default items and **skips unnamed opt-in items**; writing
`.agent/architecture/` or tracked project docs requires explicit human opt-in. Before
writing architecture docs (especially after Step 1 delta Verify on human local edits,
or on resumed Wrap-up), re-check the live candidate change set
(`git diff --no-renames --name-only <base>` + newly added untracked task files from
`git status --short -uall`) against existing `{topic}.md` `## Scope & Anchors`; surface any
new unapproved drift for explicit human opt-in before editing `{topic}.md` (never
silently edit `{topic}.md` without opt-in).

**Experience vs. burden admission check.** Before writing any candidate lesson to
`.agent/lessons/` or proposing an architecture/ADR update, ask: *if this enters the
knowledge base, is it genuinely reusable experience, or dead weight (burden)?* Classify
every candidate into one of three tiers:

1. **Clear keep** - clearly changes the first action 3 months from now, or records a
   genuine durable architectural decision (with opt-in) -> write it.
2. **Clear drop** - one-off task detail, already captured by code/git, or a generic
   truism -> drop silently (do not promote, do not log as a dropped item in
   `journal.md`, and omit from user preview; do not bother the human).
3. **Borderline (uncertain)** - genuinely unclear whether the value outweighs the
   maintenance burden -> surface it under a **"Borderline - human call"** note in the
   Verify Wrap-up preview with a 1-line pros/cons reason, so the human decides during
   the existing local-confirmation turn (zero extra interruption rounds). If such a
   candidate surfaces only here, ask the human once in this same closeout turn.

**Wrap-up anti-drift checkpoint.** Mandatory whenever this step wrote or updated any
`.agent/lessons/` file: run the baseline check from
[`knowledge.md`](knowledge.md#self-check-establish-baseline-first-then-check)
(`git log --oneline -5 && git status --short`) **first**, then its bidirectional
self-check, and triage what it reports before handing off to Submit. When
`.agent/architecture/` (or its mapped path) was touched, also confirm `ARCHITECTURE.md`
links, `{topic}.md` projections, and superseded ADR `status: deprecated` +
`superseded_by` consistency in the same batch. No knowledge edit -> no-op; do not turn
this into a full health check.

- **Blocking** - any newly introduced finding from this task (an unindexed lesson case
  this task wrote or de-indexed in `LESSONS.md`, a task reference this task broke, or
  an out-of-sync `ARCHITECTURE.md` / `{topic}.md` projection from this task): fix in
  the knowledge store or this task's notes under `.agent/tasks/{task}/`, then re-run
  until zero newly introduced findings remain.
- **Not blocking** - pre-existing or historical findings (including legacy
  `.agent/memory/` anomalies), and any missing file explainable by an unmerged branch:
  triage and report per that baseline rule; never attribute them to this task nor
  accuse a prior agent of skipping work.
- Fixes never touch source or test code (Step 1 rule).

### 3. Update `CHANGELOG.md` (when applicable)

When the project maintains `CHANGELOG.md` (or project instructions / the human asks) and this
task brings a notable change not yet recorded, add a concise entry under `[Unreleased]`
(or the project's heading/format) following the repository's existing changelog style.

### 4. Hand off immediately to Submit (`references/submit-phase.md`)

With lessons, ADRs, and `CHANGELOG.md` on disk, execute **Submit** in the same closeout
turn: it commits the verified changes plus these closeout docs, pushes the branch, opens
a **Draft MR** (unless local-only was requested), and moves the task to **`In Review`**.
Its pre-commit gate and Track A / Track B rules apply as written there.

---

## Post-Review Archive (once merged, or on direct closeout)

While a Draft MR is open in `In Review`, keep `.agent/tasks/{task}/` in place (with
`journal.md` `## Status` set to `In Review` and recording the MR link) so any follow-up
review revisions can resume seamlessly without un-archiving.

Run this lightweight archive step **immediately** when there is no MR review cycle
(human requested direct local completion), **when the human reports the MR merged**, or
**passively during a later task's Prepare** when the task's commit/branch is observed
merged into mainline (`git merge-base --is-ancestor <commit> origin/<base-branch>`
succeeds - an untrusted, read-only check, never a forced conclusion):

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

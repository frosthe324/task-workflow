# Project Knowledge Maintenance

Project knowledge lives in two on-demand directories under `.agent/` (never pre-create
empty directories or indexes):

1. **`.agent/lessons/`** - conditional troubleshooting hints and debugging judgments:
   - **Judgment layer**: `.agent/lessons/LESSONS.md` (`assets/LESSONS.md`, no frontmatter)
     - thin "when X -> do Y" retrieval index.
   - **Evidence layer**: `.agent/lessons/cases/{yyyy-MM-dd} {kebab-case}.md`
     (`assets/lesson.md`) - trigger context, reasoning, and examples.
   - **Zero legislative authority (hard red line).** Advisory hints only; never add
     obligations, override acceptance criteria, or block Verify. Binding rules belong in
     project instructions (`AGENTS.md` / `CLAUDE.md`), accepted ADRs, or coding standards.
2. **`.agent/architecture/`** - durable architectural decisions and current-state views:
   - **Index**: `.agent/architecture/ARCHITECTURE.md` (`assets/ARCHITECTURE.md`, no
     frontmatter) - thin roster of views and active ADRs.
   - **Views**: `.agent/architecture/{topic}.md` (`assets/architecture-view.md`) -
     `## Scope & Anchors`, current state, active decisions, non-goals.
   - **ADRs**: `.agent/architecture/adr/{NNNN}-{kebab-case}.md` (`assets/adr.md`).

**No `.agent/standards/`.** Coding standards use the 3-layer discovery in
`references/plan-phase.md`.

**Path mapping (`## Overrides of task-workflow`).** Projects may map architecture/ADR
paths (e.g. `docs/architecture/`, `docs/adr/`); honor the repo's existing ADR numbering.
Git-tracked vs. gitignored is the repo's choice (note local-only scope when untracked).

## Pure native OKF v0.3 frontmatter contract

Persisted knowledge docs (`lesson`, `adr`, `architecture`) and task docs (`plan`,
`journal`, `review`) use strictly native Google OKF v0.3 YAML frontmatter:

- **Native keys only**: `type`, `status` (compiled docs only), `tags`, and optional
  `superseded_by` (**only** with `status: deprecated`). Never add non-standard bare keys
  (`anchors`, `id`, `topic`, `adrs`, `supersedes`, `graduated_to`, etc.).
- **Native `status` enum**: `draft | stable | deprecated` (ADRs: `proposed` -> `draft`,
  `accepted` -> `stable`, `superseded` -> `deprecated`).
- **YAML safety**: inside `--- ... ---`, use `#` comments on own lines only (no HTML
  `<!-- -->`), single scalar values, and quote strings containing `: ` or `#`.
- **Exempt (no frontmatter)**: `LESSONS.md`, `ARCHITECTURE.md`, `kanban.md`,
  `completed-index.md`, `task-summary.md`, `clarify-questions.md`. Legacy header-less
  task docs stay readable as-is.

## Read-only legacy `.agent/memory/` probe

Whenever `.agent/memory/MEMORY.md` exists - **even if `.agent/lessons/` also exists** -
treat it as strictly **read-only**:

- Read `MEMORY.md` (and linked cases on demand) in **Prepare**, **Retrieve**, and
  **Wrap-up dedup**.
- **Never** edit, rename, delete, or auto-migrate `.agent/memory/`; write all new
  lessons to `.agent/lessons/`.
- Report pre-existing anomalies as **non-blocking**.

## When to act

- **Write** at task **Wrap-up** (`wrap-up.md`), never mid-conversation (mid-task notes go
  to `journal.md`): [Write a lesson](#write-a-lesson) /
  [Architecture & ADRs](#architecture--adrs-write--projection-sync).
- **Retrieve** before planning/implementing: [Retrieve](#retrieve).
- **Maintain** when user asks or a trigger fires: [Health check](#health-check).

---

## Write a lesson

Every lesson write must land in **both layers** (`cases/` file + `LESSONS.md` index).

### First: does it qualify?

Write only **reusable project-bound pitfalls, trade-offs, and debugging judgments**. Skip
task progress/status/temporary conventions (`plan.md` / `journal.md`), code structure or
file lists (VCS remembers), and personal project-agnostic habits.

**3-month first-action test:** will this change the first action 3 months from now? If
not, drop it. Apply the 3-tier gate in [`wrap-up.md`](wrap-up.md) (Clear keep / Clear
drop / Borderline) and dedup against `LESSONS.md` + read-only `.agent/memory/MEMORY.md`.

### File and structure

- Path: `.agent/lessons/cases/{yyyy-MM-dd} {kebab-case-entry}.md`.
- Schema: copy `assets/lesson.md` (`type: lesson`, `status: stable`, `tags: []`, title,
  and all four verbatim headings: `## Trigger context`, `## Pitfalls & strategy`,
  `## Why it's worth remembering`, `## How to judge next time`).
- **Filename, `# Title`, and conclusion must agree.**
- **`## Trigger context` is immutable** once written.

### Update `LESSONS.md` in the same batch

Create `.agent/lessons/LESSONS.md` from `assets/LESSONS.md` on the first lesson, then:

1. File under an existing topic (open a new topic only if none fits; avoid single-case
   sections).
2. Add at least one concise `"trigger -> action"` judgment from `## How to judge next
   time` (keep mechanisms in the case file; encode spaces as `%20` or wrap in `<...>`):
   `- trigger scenario -> what to do. -> [{yyyy-MM-dd} {kebab-case}.md](cases/{yyyy-MM-dd}%20{kebab-case}.md)`.
3. Mark status only on exception (`graduated`, `fixed & verified`, `overturned`).

### Self-check: establish baseline first, then check

**Run immediately after writing or updating `.agent/lessons/`** (also invoked by the
Wrap-up anti-drift checkpoint).

**Order cannot be reversed - establish baseline first.** Tracked knowledge files vary
with the branch while untracked task notes do not; checking on an unmerged-branch
baseline without reading git state first causes phantom missing-file reports.

```bash
git log --oneline -5 && git status --short      # step 1, never skip (non-git: note VCS state)
```

Then verify both directions. Primary check - `scripts/knowledge-check.mjs --root .
--json` (`--help` lists every path override; read-only, exit `0` clean / `1` blocking /
`2` usage):

```bash
node <skill-dir>/scripts/knowledge-check.mjs --root . --json
```

**Degraded fallback (no Node available)** - shell only, needs `rg` (`--no-ignore
--hidden`: `.agent/` is often gitignored, and any stderr means the scan failed):

```bash
# Direction 1: every case in .agent/lessons/cases/ is referenced by LESSONS.md
links="" loaded=""
for f in .agent/lessons/cases/2*.md; do
  [ -f "$f" ] || continue
  if [ -z "$loaded" ]; then
    pre='(?:\./|/?\.agent/lessons/)?(?:cases/)?'
    tgt='([^)"\x27<>#[:cntrl:]]+\.md)'
    tail='(?:#[^)[:space:]]*)?(?:[[:space:]]+(?:"[^"]*"|\x27[^\x27]*\x27))?\)'
    links="$(rg --no-filename -o -r '$1$2' "\]\((?:<$pre$tgt(?:#[^>]*)?>|$pre$tgt)$tail" \
      .agent/lessons/LESSONS.md | sed 's/%20/ /g')"
    loaded=1
  fi
  printf '%s\n' "$links" | grep -qxF -- "${f##*/}" || echo "unreferenced: $f"
done

# Direction 2: lesson case paths referenced in .agent/tasks/ must exist
if [ -d .agent/tasks ]; then
  re='[A-Za-z0-9_./-]*lessons/cases/20[0-9][0-9][^)"\x27`<>:;/[:cntrl:]]+?\.md'
  end='(?:[)"\x27`<>#?,;:[:space:]]|\.[[:space:]]|\.$|$)'
  rg --no-filename --no-ignore --hidden -g '*.md' -o -r '$1' "($re)$end" \
    .agent/tasks/ \
    | sed -nE 's/%20/ /g; s,^((/?\.agent/)|(\.\./)+|\./)?lessons/cases/,lessons/cases/,p' \
    | sort -u | while IFS= read -r f; do
        [ -f ".agent/$f" ] || echo "✗ referenced but missing: $f"
      done
fi
```

When Direction 2 reports a missing file, ask **"is there an unmerged branch?"** before
assuming a skipped write.

---

## Architecture & ADRs: Write & Projection Sync

Writing `.agent/architecture/` (or mapped paths) always requires **explicit human opt-in**
at `[Human Confirm]` or Wrap-up (confirming delivery alone skips unnamed opt-in items).

### Write-time same-batch projection

1. **Write ADR** from `assets/adr.md` (`type: adr`, `status: stable` accepted / `draft`
   proposed, `tags: []`), honoring mapped repo ADR numbering.
2. **`status: draft` ADRs** are proposals only: never add to `ARCHITECTURE.md`'s
   `## Active ADR Roster`, never update `{topic}.md`, never deprecate prior ADRs.
3. **Same-batch projection (`status: stable` only)** (create `ARCHITECTURE.md` from
   `assets/ARCHITECTURE.md` on demand):
   - Update `ARCHITECTURE.md` `## Active ADR Roster` (and `## Current-State Views` if a
     view was added).
   - Sync existing `{topic}.md` `## Current State` and `## Active Decisions`.
   - **When superseding an old ADR**: set old ADR to `status: deprecated` +
     `superseded_by: <new-adr-path>` (quoted if `: ` or `#`), note `> Supersedes:
     ADR-{old}` in the new ADR body, update `ARCHITECTURE.md`, and replace the old entry
     in `{topic}.md`'s `## Active Decisions`.

### Deterministic opt-in view creation triggers

Propose creating `{topic}.md` from `assets/architecture-view.md` (body `## Scope &
Anchors` bullet list, never `anchors:` frontmatter) **only** when: `>= 2` ADRs share a
topic/tag with no view yet, an `L3` task establishes/reshapes a major boundary, or the
human explicitly requests one.

### No-ADR `Scope & Anchors` drift reverse sync

During **Verify** (re-checked in **Wrap-up** before architecture writes), if `{topic}.md`
views exist: compare `git diff --no-renames --name-only <base>` plus newly added
untracked task files from `git status --short -uall` against each view's `## Scope &
Anchors`. If touched files overlap without an ADR and boundaries/invariants drifted,
queue an **opt-in** view refresh (never edit views in Verify or without opt-in in
Wrap-up). `node <skill-dir>/scripts/knowledge-check.mjs --base <git-ref>` checks this
read-only and reports `arch-anchor-drift` as a non-blocking warning.

---

## Retrieve

- **Lessons**: scan `.agent/lessons/LESSONS.md` (+ read-only `.agent/memory/MEMORY.md` if
  present); open `cases/` only for details. Zero legislative authority.
- **Architecture**: scan `.agent/architecture/ARCHITECTURE.md` (or mapped path); open
  matching `{topic}.md` views and active ADRs (binding design context).
- **Verify frozen facts** (files, symbols, configs) before relying on them.

---

## Health check

Applies to `.agent/lessons/` (triggers: **8+ new cases** / **3+ months** / **conclusion
overturned**). Update `LESSONS.md`'s `## Maintenance rules` blockquote in the same batch
(date, store size, actions, and **declined items + revival conditions**).

### Don't merge cases by default

Merging destroys immutable `## Trigger context`. Intervene only for: (1) duplicate root
cause, (2) graduated conclusion, (3) overturned hypothesis, or (4) cross-store dup.

### Graduation

When a lesson stabilizes (verified across 2+ instances), propose graduating it with human
confirmation: coding conventions -> style guide; architecture -> `.agent/architecture/`;
workflow rules -> `AGENTS.md` / `CLAUDE.md`; tooling/setup -> `README.md` or setup doc.

**After graduation:** keep the case, set `status: deprecated` + `superseded_by:
<target-doc-path>`, add `> **Graduated**: ... see <target-doc>` under `# Title`, mark
`graduated` in `LESSONS.md`, and point the link to the formal doc.

### Checklist

1. **Filename / heading / conclusion agree.** On overturn, preserve VCS history, keep
   `## Trigger context`, demote old reasoning to a counter-example, update links, and
   set `status: deprecated` + `superseded_by: <path>` when replaced.
2. **Coverage & dead links & stale source paths & index bloat**: run
   [Self-check](#self-check-establish-baseline-first-then-check) (baseline first) and
   `scripts/knowledge-check.mjs --json`, which reports orphans, `lessons-dead-link`,
   `lessons-stale-source-path` (warning), and `judgmentP90Chars` (**P90**, not median,
   catches mechanism leaks in judgment lines).
3. **Graduation candidates**: scan actively.

### Present a list before deleting

Deletion is irreversible: list per-item disposition (what, why, where info went) and get
human confirmation first. Reversible edits (renaming, re-indexing) need no pause.

---

## Related files

- [`wrap-up.md`](wrap-up.md) | `assets/LESSONS.md`, `assets/lesson.md`,
  `assets/ARCHITECTURE.md`, `assets/architecture-view.md`, `assets/adr.md` |
  `.agent/tasks/{task}/journal.md`.

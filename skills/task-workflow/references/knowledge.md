# Project Knowledge Maintenance

Project knowledge lives in two local-first directories under `.agent/`, created **on
demand** (never pre-create empty directories or empty index files):

1. **`.agent/lessons/`** - conditional troubleshooting hints and debugging judgments:
   - **Judgment layer**: `.agent/lessons/LESSONS.md` (`assets/LESSONS.md`, no frontmatter)
     - thin "when X -> do Y" index; sole retrieval entry point.
   - **Evidence layer**: `.agent/lessons/cases/{yyyy-MM-dd} {kebab-case}.md`
     (`assets/lesson.md`) - full trigger context, reasoning, and examples.
   - **Zero legislative authority (hard red line).** Lessons are advisory hints only.
     They never add hard obligations, override acceptance criteria, or block Verify.
     Binding rules belong in project instructions (`AGENTS.md` / `CLAUDE.md`), accepted
     ADRs, or formal coding-standard docs.
2. **`.agent/architecture/`** - durable architectural decisions and current-state views:
   - **Index**: `.agent/architecture/ARCHITECTURE.md` (`assets/ARCHITECTURE.md`, no
     frontmatter) - thin roster of current-state views and active ADRs.
   - **Current-state views**: `.agent/architecture/{topic}.md`
     (`assets/architecture-view.md`) - subsystem boundaries (`## Scope & Anchors`),
     current state, active decisions, and non-goals.
   - **ADRs**: `.agent/architecture/adr/{NNNN}-{kebab-case}.md` (`assets/adr.md`) -
     durable architectural choices and trade-offs.

**No `.agent/standards/`.** Coding standards are resolved via the 3-layer discovery in
`references/plan-phase.md` (repo docs/configs -> declared external source/skill ->
community fallback). Never create `.agent/standards/`.

**Path mapping (`## Overrides of task-workflow`).** Projects may map architecture and
ADR paths to tracked repo folders (for example `Architecture path: docs/architecture/`,
`ADR path: docs/adr/`). When mapped, honor the target repo's existing ADR numbering
convention rather than forcing a conflicting prefix. Whether the stores are git-tracked
or gitignored is the repository's choice; when untracked, notes are local to this
checkout (state so when relevant).

## Pure native OKF v0.3 frontmatter contract

All persisted knowledge docs (`lesson`, `adr`, `architecture`) and task docs (`plan`,
`journal`, `review`) use strictly native Google OKF v0.3 YAML frontmatter:

- **Native keys only**: `type`, `status` (compiled docs only), `tags`, and optional
  `superseded_by` (paired **only** with `status: deprecated`). Never add non-standard
  bare keys (`anchors`, `id`, `topic`, `adrs`, `supersedes`, `graduated_to`, etc.) to
  frontmatter.
- **Native `status` enum only**: `draft | stable | deprecated` (for ADRs: `proposed` ->
  `draft`, `accepted` -> `stable`, `superseded` -> `deprecated`).
- **Lightweight-YAML safety**: inside `--- ... ---`, use `#` comments on their own
  lines only (never HTML `<!-- -->`), single scalar enum values (never `draft | stable`),
  and quote paths or strings containing `: ` or `#`.
- **Exempt (no frontmatter)**: `LESSONS.md`, `ARCHITECTURE.md`, `kanban.md`,
  `completed-index.md`, `task-summary.md`, `clarify-questions.md`. Legacy header-less
  task docs remain readable as-is without forced rewrites.

## Read-only legacy `.agent/memory/` probe

Whenever `.agent/memory/MEMORY.md` exists - **even if `.agent/lessons/` also exists** -
treat it strictly as a **read-only** legacy store:

- Read `MEMORY.md` (and linked cases on demand) during **Prepare**, **Retrieve**, and
  **Wrap-up dedup** so prior judgments are not stranded.
- **Never** edit, rename, delete, or auto-migrate files inside `.agent/memory/`; write
  every new lesson into `.agent/lessons/` (`LESSONS.md` + `cases/`).
- Report pre-existing anomalies as **non-blocking**; a dedicated migration workflow
  picks them up later.

## Three actions

| Situation | Action |
|---|---|
| You have a qualified lesson or approved architectural decision to record | [Write a lesson](#write-a-lesson) / [Architecture & ADRs](#architecture--adrs-write--projection-sync) |
| You are about to plan/implement and want prior lessons or architecture context | [Retrieve](#retrieve) |
| The user asks to clean up lessons, or a health-check trigger is met | [Health check](#health-check) |

**When to write**: at **task wrap-up**, not mid-conversation - batch review reveals
cross-observation relationships and avoids hollow truisms. Mid-task observations go into
`.agent/tasks/{task}/journal.md`; orchestration lives in [`wrap-up.md`](wrap-up.md).

---

## Write a lesson

Every lesson write must land in **both layers** (`cases/` file + `LESSONS.md` index);
writing only one equals not writing.

### First: does it qualify?

Worth writing: **reusable project-bound pitfalls, trade-offs, debugging judgments.** Do
**not** write:

- Current progress, task status, release notes, task-only temporary conventions - those
  stay in `plan.md` / `journal.md`.
- Expiring topic numbers or routine code structure / file lists - VCS remembers.
- Personal, project-agnostic habits - keep in user global instructions, not `.agent/`.

**3-month first-action test:** three months from now, in a similar situation, will this
change the first action? If not, drop it. Apply the 3-tier **experience vs. burden** gate
in [`wrap-up.md`](wrap-up.md) (Clear keep / Clear drop / Borderline for human call), and
dedup against `LESSONS.md` plus read-only `.agent/memory/MEMORY.md` if present.

### File and structure

- Path: `.agent/lessons/cases/{yyyy-MM-dd} {kebab-case-entry}.md`.
- Schema: copy `assets/lesson.md` (single source of truth - native OKF frontmatter
  `type: lesson`, `status: stable`, `tags: []`, title, and the four verbatim headings
  `## Trigger context`, `## Pitfalls & strategy`, `## Why it's worth remembering`,
  `## How to judge next time`). None are skippable.
- **Filename, `# Title`, and current conclusion must agree** (a drifted filename routes
  searchers to the wrong conclusion).
- **`## Trigger context` is immutable once written.** Never edit it later; it preserves
  the original evidence that allows a conclusion to be overturned cleanly.

### Update `LESSONS.md` in the same batch

Immediately after writing the case file (creating `.agent/lessons/LESSONS.md` from
`assets/LESSONS.md` on the first lesson):

1. File under an existing topic in `LESSONS.md` (open a new topic only when none fits;
   avoid single-case sections).
2. Distill **at least one** judgment from `## How to judge next time` (URL-encode the
   space in the link destination with `%20`, or wrap in `<...>`):
   `- trigger scenario -> what to do. -> [{yyyy-MM-dd} {kebab-case}.md](cases/{yyyy-MM-dd}%20{kebab-case}.md)`.
   One case may yield multiple judgment lines.
3. Keep judgment lines concise ("trigger -> action" only); mechanism explanations stay
   in the case file so progressive disclosure does not degrade.
4. Mark status only on exception (`graduated`, `fixed & verified`, `overturned`).
   Valid-by-default entries carry no extra status tag.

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

Writing or updating `.agent/architecture/` (or project-mapped `docs/architecture/` /
`docs/adr/`) always requires **explicit human opt-in** at `[Human Confirm]` or Wrap-up
(confirming delivery alone skips unnamed opt-in items).

### Write-time same-batch projection

1. **Write ADR** from `assets/adr.md` (`type: adr`, `status: stable` when accepted or
   `status: draft` when still proposed, `tags: []`). Honor the target repo's ADR
   numbering when mapped via `## Overrides of task-workflow`.
2. **`status: draft` ADRs are proposals only.** A `draft` ADR must **not** enter
   `ARCHITECTURE.md`'s `## Active ADR Roster`, must **not** update current-state
   `{topic}.md` views, and must **not** mark any prior ADR `status: deprecated`.
3. **Same-batch projection runs only when an ADR is accepted as `status: stable`**
   (creating `ARCHITECTURE.md` from `assets/ARCHITECTURE.md` on demand):
   - **Update `ARCHITECTURE.md`** under `## Active ADR Roster` (and
     `## Current-State Views` if a view was added).
   - **Sync existing `{topic}.md` view**: if a view already covers this topic, update
     `## Current State` and `## Active Decisions` in the same batch.
   - **Superseding an old ADR**:
     - Set the old ADR's frontmatter to `status: deprecated` and add
       `superseded_by: <path-to-new-adr>` (quote if path contains `: ` or `#`).
     - Record `> Supersedes: ADR-{old}` in the new ADR body.
     - Update `ARCHITECTURE.md` and **remove the old decision** from `{topic}.md`'s
       `## Active Decisions`, replacing it with the new ADR.

### Deterministic opt-in view creation triggers

Propose creating a new current-state view `{topic}.md` from
`assets/architecture-view.md` (body `## Scope & Anchors` = fixed bullet list of repo
paths/globs, never `anchors:` frontmatter) **only** when one trigger holds:

- `>= 2` ADRs share the same topic or tag and no view exists for it yet;
- an `L3` task establishes or reshapes a major architectural boundary; or
- the human explicitly requests a topic view.

### No-ADR `Scope & Anchors` drift reverse sync

Code can evolve without a new ADR. During **Verify** (re-checked in **Wrap-up** before
writing architecture docs), when `{topic}.md` views exist:

1. Compare the full candidate change set - `git diff --no-renames --name-only <base>`
   (committed, staged, and unstaged against `<base>`) plus newly added untracked
   source/config/doc paths from `git status --short -uall` - against each view's
   `## Scope & Anchors` paths/globs.
2. If touched files overlap a view's anchors without an ADR already updating it, check
   whether invariants, boundaries, or owned paths in `## Current State` /
   `## Scope & Anchors` drifted.
3. If drifted, queue an **opt-in** view refresh in `[Human Confirm]` / Wrap-up (never
   edit architecture views during Verify, and never silently edit `{topic}.md` in
   Wrap-up without explicit human opt-in).

`node <skill-dir>/scripts/knowledge-check.mjs --base <git-ref>` performs steps 1-2
read-only and reports `arch-anchor-drift` as a **non-blocking** warning.

---

## Retrieve

- **Lessons**: scan relevant topics in `.agent/lessons/LESSONS.md` first (plus
  read-only legacy `.agent/memory/MEMORY.md` whenever present). Open a `cases/` file
  only for preconditions or reproduction details; lessons keep zero legislative power.
- **Architecture**: scan `.agent/architecture/ARCHITECTURE.md` (or overridden path)
  when present; open matching `{topic}.md` views and active ADRs for touched subsystems.
  Accepted ADRs and architecture views are binding design context.
- **Verify frozen facts**: confirm referenced files, symbols, and configs still exist
  before relying on them.

---

## Health check

Applies to `.agent/lessons/` (triggers: **8+ new cases** since last check / **3+ months**
/ **existing conclusion overturned**).

Update the `## Maintenance rules` blockquote in `LESSONS.md` in the same batch: date,
store size, actions taken, and **items evaluated but declined, plus their revival
conditions** (so the next check does not re-litigate them).

### Don't merge cases by default

Similar cases carry information at their boundaries, and merging irreversibly destroys
immutable `## Trigger context`. Act with a scalpel only for: (1) duplicate root cause,
(2) conclusion graduated into formal docs, (3) hypothesis overturned, or (4) cross-store
duplication.

### Graduation: moving stable conclusions into formal docs

When a lesson has stabilized (verified across 2+ instances, unlikely to be altered by
new evidence), propose graduating it into formal documentation:

| Lesson type | Target doc |
|---|---|
| Coding conventions, code taste | Project coding standards / style guide |
| Architecture decisions, design trade-offs | `.agent/architecture/` (or mapped architecture/ADR path) |
| Workflow conventions, process rules | Project `AGENTS.md` / `CLAUDE.md` (or `.agent/AGENTS.md`) |
| Tool / environment setup | Project `README.md` or setup doc |

Present candidates (case, target doc, target section) for human confirmation first; if
no target doc exists, propose creating one rather than letting stable rules rot.

**After graduation:** keep the case for traceability, set its frontmatter to
`status: deprecated` + `superseded_by: <target-doc-path>`, add
`> **Graduated**: ... see <target-doc>` under `# Title`, mark `graduated` in
`LESSONS.md`, and point the judgment link to the authoritative doc.

### Checklist

1. **Filename / heading / conclusion agree.** On overturn, rename preserving VCS
   history, update links in the same batch, keep `## Trigger context` intact, demote old
   reasoning to a counter-example subsection, and set `status: deprecated` +
   `superseded_by: <path>` when replaced.
2. **Coverage.** Run [Self-check](#self-check-establish-baseline-first-then-check)
   Direction 1 (baseline first).
3. **Dead links.** `knowledge-check.mjs --json` reports `lessons-dead-link`. Degraded
   (no Node): `rg -o '\]\((?:cases/)?(2[^)]*\.md)\)' .agent/lessons/LESSONS.md`, then
   confirm each target exists.
4. **Graduation candidates.** Scan actively - do not wait for them to be obvious.
5. **Index bloat.** Check judgment line length using **P90, not median** (a growing long
   tail of mechanism leaks stays invisible in the median); `knowledge-check.mjs --json`
   reports it as `judgmentP90Chars`.
6. **Referenced source files still exist.** `knowledge-check.mjs --json` reports
   `lessons-stale-source-path` as a non-blocking `warning`; degraded (no Node):
   `rg --no-ignore --hidden -o '[A-Za-z0-9_/+.-]+\.(?:ts|tsx|py|cs|go|rs|java)' .agent/lessons/`
   then confirm each path exists (never silence stderr).

### Present a list before deleting

Deletion is irreversible. List a per-item disposition (what to delete, why, where the
information went) and obtain human confirmation before deleting. Reversible edits
(renaming, adding judgments, editing indexes) may proceed without waiting.

---

## Related files

- [`wrap-up.md`](wrap-up.md) - task closeout caller of this reference.
- `assets/LESSONS.md`, `assets/lesson.md`, `assets/ARCHITECTURE.md`,
  `assets/architecture-view.md`, `assets/adr.md` - authoritative templates.
- `.agent/tasks/{task}/journal.md` - raw process log read during wrap-up.

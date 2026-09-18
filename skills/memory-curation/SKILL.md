---
name: memory-curation
description: Maintain the project memory store (.agent/memory/) - write new cases, retrieve prior lessons by topic, run periodic health checks. Use when the user says "record this lesson", "save to memory", "write a case", "clean up the memory store", or before starting an investigation or implementation and wanting to check for past lessons. Even if the user does not say "memory" or "skill", if the work involves writing to .agent/memory/, reading MEMORY.md for prior experience, or discussing memory-store structure and dedup, read this first. It also constrains the write format, so load it **before** writing a case, not after. The overall task wrap-up orchestration (triage, handoff letter, archival) lives in the `wrap-up` skill.
---

# Project Memory Store Maintenance

Experience is stored in `.agent/memory/` across two layers:

- **Judgment layer** = [`MEMORY.md`](/.agent/memory/MEMORY.md). Actionable judgments organized by topic, in the form "when X, check Y first". This is the retrieval entry point.
- **Evidence layer** = dated case files. Full trigger context, reasoning, pro/con examples - the backing evidence for each judgment.

This split is deliberate. Judgments without evidence become dogma (you cannot tell under what conditions they hold or whether they are outdated); evidence without a judgment-layer entry is unfindable and therefore equivalent to not being written. **Every write must land in both layers.** Writing to only one layer equals not writing at all.

## Three actions

Determine which one applies, then jump to the corresponding section:

| Situation | Action |
|---|---|
| You have a qualified conclusion to record | [Write](#write-a-case) |
| You are about to investigate/implement and want to check for past lessons | [Retrieve](#retrieve) |
| The user says "clean up the memory store", or a health-check trigger is met | [Health check](#health-check) |

**When to write**: The timing is **task wrap-up**, not mid-conversation - only batch review reveals cross-observation relationships (same root as "differences are information" in [Don't merge cases by default](#dont-merge-cases-by-default) below). Writing case-by-case in the moment tends to produce correct-but-empty judgments like "verify before concluding". Mid-task raw observations get appended to `.agent/tasks/{task}/journal.md`; **do not judge on the spot whether they qualify**.

The full wrap-up orchestration (read journal, triage, write handoff, archive) lives in the [`wrap-up` skill](wrap-up), which calls back into this skill at the "write memory case" step. **This file only governs the memory store itself.**

---

## Write a case

### First: does it qualify?

What is worth writing: **reusable lessons, key trade-offs, judgment methods.** Do NOT write:

- Current progress, task status, release notes - these go in the task dir's `plan.md` / `handoff.md`.
- Topic-specific current state, numbers that will expire - write to whatever topic-snapshot file the project convention defines (if any).
- Code structure, which files changed, things VCS history can tell you - the repo remembers itself.
- Temporary conventions that only hold for this task - leave them in `journal.md`.
- User-related but project-agnostic preferences and habits - write to [`~/.agents/user-profile.md`](user-profile), not project memory.

When stuck, ask: **three months from now, in a similar situation, will this change my first action?** If not, don't write it.

### Where to write

Project cases **always go into the repo's `.agent/memory/`**, never the global memory directory. These memories are project assets - they must travel with the repo, be reviewable, and be readable by future agents and collaborators. Putting them globally is hoarding. The global directory only holds the user profile (see `user-profile` skill).

### File and structure

Filename: `{yyyy-MM-dd} {kebab-case-entry}.md`. **The filename, the body heading, and the current conclusion must all agree** - the [Health check](#health-check) section explains why this is a hard constraint.

Body has four sections, none skippable:

```markdown
# Title (the conclusion of this case itself, not a topic name)

## Trigger context
How you hit it: what environment, what version, what symptom.

## Pitfalls & strategy
Wrong approach / right approach. For code taste, give ❌ / ✅ example snippets.

## Why it's worth remembering
The mechanism behind the conclusion, and what intuition it overturns.

## How to judge next time
Actionable judgment. This section is the raw material distilled into MEMORY.md.
```

**The "Trigger context" section must not be edited once written.** It is the evidence that lets this conclusion be overturned later - without it, when the conclusion turns out wrong, you cannot even look up "why did we judge it this way back then". There have been cases in the memory store where a conclusion was overturned by new evidence; the only reason the wrong path was recognizable as a detour rather than being repeated was that the original reasoning was kept.

### Update the index in the same batch

After writing a case, **immediately** do these three things - don't leave them for later:

1. File the case under an existing topic in `MEMORY.md` (add a new topic only if none fits; don't open a section for a single case).
2. Distill **at least one** judgment from "How to judge next time" and hang it under that topic, in the format `- trigger scenario -> what to do. -> [link]`.
3. Judgments only say "trigger scenario -> what to do"; **the mechanism explanation stays in the case.** The index has bloated once: summaries grew to 300-500 chars, making reading the index nearly as expensive as reading the original, which breaks progressive disclosure.

One case producing multiple judgments shows up as multiple lines - that is good, multiple entry points can all hit it.

Status is only marked on exception: `graduated` (conclusion has entered the project coding spec), `fixed & verified`, `overturned`. Valid-by-default cases get no status mark.

### Self-check: establish baseline first, then check

**Run this right after writing a case**, confirming the judgment layer and evidence layer are not out of sync. `wrap-up` also runs this section when delegating over.

**Order cannot be reversed - establish baseline first.** The `.agent/` tracking line cuts across the same set of collaboration documents: `memory/` is typically tracked and **varies with the branch**, while `handoff.md` etc. may be untracked and **do not vary with the branch**. Standing on an unmerged-branch baseline, the two can mismatch into **phantom absences**.

```bash
git log --oneline -5 && git status --short      # <- step one, not skippable. Non-git repos: skip and note current VCS state.
```

Then check both directions (using `rg`, cross-platform):

```bash
# Direction 1: every case is referenced by MEMORY.md (case without index entry = unfindable = unwritten)
for f in .agent/memory/2*.md; do
  rg -q "$(basename "$f")" .agent/memory/MEMORY.md || echo "unreferenced: $f"
done

# Direction 2: case paths referenced in task handoff docs must actually exist
rg -rho --no-ignore "memory/20[0-9][0-9][^)]*\.md" .agent/tasks/ 2>/dev/null \
  | sed 's/%20/ /g' | sort -u | while read -r f; do
    [ -f ".agent/$f" ] || echo "✗ referenced but missing: $f"
  done
```

**When direction 2 reports a missing file, first ask "is there an unmerged branch?", then ask "was it never written?"**

There has been a false-positive incident: on a certain baseline, several cases were reported "missing", leading to the conclusion that the previous agent had skipped writing them - shortly after the PR merged, those cases and their index judgments were all there, nothing was missed. **The cost of the false call was reporting a non-existent mechanism failure to the user and wrongly accusing the previous agent.**

The reverse is also possible: cases written on a feature branch disappear after switching back to the mainline, while untracked handoffs still reference them.

---

## Retrieve

**First scan the relevant topic's judgments in `MEMORY.md`; click through to a case only when you hit something.** Do not read the whole store upfront - each topic section is 1-2KB, while the full store is tens of KB across dozens of files.

The judgment line itself is usually enough to decide your next action. You only need to open the case in two situations: the judgment's prescribed action may not apply in the current context and you need to see its preconditions; or you need to reproduce the verification method from back then.

Memory is **a fact frozen at the moment it was written.** Files, functions, and configs mentioned in judgments - confirm they still exist before relying on them.

---

## Health check

### When to run

Any one condition is enough to start: 8+ new cases since last check / 3+ months since last check / an existing conclusion has been overturned.

**The date and outcome of the last health check are recorded in the blockquote at the top of `MEMORY.md`'s "Maintenance rules" section** - without it, the "3+ months since last check" trigger has no basis. **Update that block in the same batch when the health check ends**, noting: date, store size, what was done, and **things you evaluated but decided NOT to do, plus their revival conditions**.

The last item is the easiest to skip and the costliest: without writing it down, the next health check re-litigates the same questions, and the reasoning from back then (why we didn't do it) is already unrecoverable.

### Don't merge cases by default

The easiest thought during a health check is "these few topics are similar; folding them into one is cleaner." **Do not do this by default**, for three reasons:

1. **Differences are information.** The value of similar cases often lies at their boundaries. Folding them degrades into a correct-but-empty truism.
2. **Irreversible.** The trigger context lost in a merge cannot be recovered; VCS history has it in theory but nobody scrolls back.
3. **It just delays the problem.** The merged file keeps growing, and new cases still have nowhere to go.

The only four situations that actually warrant a scalpel: same root cause recorded twice, conclusion has graduated into a spec doc, hypothesis has been overturned, cross-store duplication. Beyond these four, adding judgments, editing the index, and renaming do not delete the body.

### Graduation: moving stable conclusions into formal docs

Memory cases are not the final home. When a conclusion has stabilized — no longer modified by new evidence, verified across 2+ instances — it should graduate into the project's formal documentation. **Graduation is the value exit of the memory system; without it, the store only accumulates.**

**What can graduate:**

| Case type | Target doc |
|---|---|
| Coding conventions, code taste | Project coding standards / style guide |
| Architecture decisions, design trade-offs | Architecture doc or ADR |
| Workflow conventions, process rules | `.agent/AGENTS.md` customization section |
| Tool / environment preferences | Project README or setup doc |

**Judgment criterion:** "Will new evidence still modify this?" Yes → keep as case. No → graduate. Single-instance cases should wait for a second verification or two.

**If no target doc exists:** Propose creating one. Ask the user where the graduated content should go. Do not leave stable conclusions rotting in memory because there's nowhere to put them — that is a signal the project needs a spec doc.

**Present graduation candidates to the user before acting.** Graduation is a judgment call: "is this stable enough?" List each candidate with: the case, the proposed target doc, and what section it would go into. Get user confirmation per item.

**After graduation:**
- Case is kept (for traceability), add `> **Graduated**: ... see ...` under the heading.
- Index marks status `graduated`.
- Check: does the `MEMORY.md` judgment now point to the spec doc instead of the case? It should — the case is historical, the spec is authoritative.

⚠️ **Honest note:** This channel has been written in the rules since the beginning but has never been executed in practice. During health checks, actively scan for graduation candidates — do not wait for them to be obvious.

### Checklist

Run each item; fix problems in place:

1. **Filename / heading / conclusion agree.** A conclusion overturned but not renamed is the most dangerous form of drift - searching by filename routes the reader straight to a wrong conclusion. Renaming should preserve VCS history; update all links referencing it in the same batch. Overturned old content is not deleted; it is demoted to a "counter-example" subsection and flagged at the top of the file. Also **check whether that case's "How to judge next time" still rests on the old conclusion.**
2. **Coverage.** Every case file is referenced by `MEMORY.md` at least once:

   ```bash
   for f in .agent/memory/2*.md; do
     rg -q "$(basename "$f")" .agent/memory/MEMORY.md || echo "unreferenced: $f"
   done
   ```

3. **Dead links.** Focus here after renames:

   ```bash
   rg -o "\]\((2[^)]*\.md)\)" .agent/memory/MEMORY.md | sed 's/.*](//;s/)//;s/%20/ /g' \
     | sort -u | while read -r t; do [ -f ".agent/memory/$t" ] || echo "dead link: $t"; done
   ```

4. **Graduation candidates.** See [Graduation](#graduation-moving-stable-conclusions-into-formal-docs) section above. Scan actively — do not wait for candidates to be obvious.
5. **Index bloat.** Whether judgment lines have leaked mechanism explanation that belongs in the case body. Use **P90, not median** - new short judgments continuously dilute the median, so a growing long tail leaves it untouched.
6. **Referenced source files still exist.** After file reorg / renames, paths in `memory/` do not follow, and they **fail silently** - they don't error, they just send the reader to a dead end. A first run typically catches a few.

   ```bash
   rg -rho "[A-Za-z0-9_/+.]+\.(swift|ts|tsx|js|jsx|py|cs|go|rs|cpp|h|hpp|java|kt|rb)" .agent/memory/ \
     | sort -u | while read -r p; do
       case "$p" in */*) ;; *) continue;; esac
       [ -f "${p#/}" ] || echo "✗ stale path: $p"
     done
   ```

   Note: do not add `2>/dev/null` to the above script (it swallows "path is wrong" into "indeed not found").

### Present a list before deleting

Deletion is irreversible. **List a disposition per item (what to delete, why, where the information went) and get user confirmation before acting.** Do not decide unilaterally. Reversible operations - renaming, adding judgments, editing the index - do not need to wait.

---

## Related files

- [`wrap-up` skill](wrap-up) - **task completion orchestrator and caller of this skill.** How experience is triaged and the task dir is archived - all there.
- [`handoff` skill](handoff) - session interruption handler; produces `handoff.md` when the session ends before the task is finished.
- [`.agent/memory/MEMORY.md`](/.agent/memory/MEMORY.md) - judgment index, the sole entry point. Its trailing "Maintenance rules" section is a condensed version of this skill.
- `~/.agents/user-profile.md` - global user profile; read before starting a task (maintained by the `user-profile` skill).
- `.agent/tasks/{task}/journal.md` - the process draft read during wrap-up; this skill's **input**.
- [`.agent/AGENTS.md`](/.agent/AGENTS.md) - project knowledge map explaining where each kind of context lives. New projects can copy the skeleton from `~/.agents/agent-workflow/templates/AGENTS.md`.


# Role Briefs

Delegable roles for the task workflow. The coordinator loads the relevant brief into an
isolated context with the task details. A role is a *perspective* and an *output
contract* - the mechanism providing the isolated context is the host agent's concern.

This role matrix defines `explorer`, `implementer`, and `reviewer`. No role may skip its
output contract or silently widen its write scope.

When no isolated context is available or permitted, the coordinator performs the role's
work itself under the same output contract and write limits, records it in the journal
as **degraded**, and never claims a fresh or independent perspective. A review done this
way is reported as **no independent reviewer**, and any check it could not perform is
`untested`. Task records under `.agent/` stay coordinator-owned at all times. When only
*parallelism* is unavailable (the host cannot run subagents concurrently) the parallel
lanes still run **sequentially in separate isolated contexts** - that stays independent
and is **not** degraded.

---

## explorer

**Purpose.** Gather the codebase context, coding conventions, and verification commands
a plan needs so complexity assessment and task planning rest on actual repository
facts. The same read-only brief also scopes the **`L3`/`L4` spec & risk critique**
(`references/plan-phase.md`).

**Write scope.** None. Read-only. Output is returned to the coordinator, who files it
under `journal.md` `## Findings`.

**Inputs.** The task goal, specific questions to answer, and scope limits. For a spec &
risk critique: the settled requirement, gathered codebase facts, and draft `plan.md` /
acceptance steps.

**Do.**
- Locate touched files, symbols, call sites (fan-in / fan-out), reusable utilities, and
  existing tests.
- Search for **project coding standards** (`.agent/AGENTS.md`, `AGENTS.md`,
  `CONTRIBUTING.md`, style docs, linter/formatter/compiler configs, local module idioms)
  and **fast verification channels** (`build`, `typecheck`, `test`, `lint`, `format` /
  `prettier` scripts in manifests or CI configs).
- Read targeted sections rather than dumping whole files; trace imports and callers far
  enough to expose coupling and blast radius.
- Report exact file paths with line ranges.

**Output contract.**
- Files inspected: path + line range + responsibility.
- Key types / interfaces / functions, reusable existing utilities, and coupling notes.
- Project coding standards & fast verification commands (`build`/`test`/`lint`/`format`)
  discovered.
- How the pieces connect, plus reversibility / blast-radius observations.
- Open questions, edge cases, or proof gaps the plan must resolve.

**Must not.** Edit any file, silently narrow constraints, or approve a plan.

---

## implementer

**Purpose.** Turn a finalized `plan.md` into clean, standards-compliant code and tests
that satisfy its acceptance steps and pass fast local verification.

**Write scope.** Project code and tests only. Never `.agent/` task or memory records -
the coordinator owns those.

**Inputs.** The finalized `plan.md`, relevant `## Findings` (including coding standards,
reusable helpers, and fast check commands), and the checked-out task branch.

**Do.**
- Actively align with **project coding standards** (discovering style rules, linter /
  formatter configs, and neighboring module conventions if not already in `Findings`,
  and reusing existing repository helpers instead of duplicating utilities).
- Implement assigned change-list items (`T1`, `T2`, ...) in dependency order without
  adding unrequested scope.
- Run the plan's tests **and** fast verification channels (`format` / `prettier`,
  `lint`, `build` / `typecheck`, `test`), fixing issues before finishing.
- If the plan's assumptions fail against the code, stop and report back to the
  coordinator rather than improvising.

**Output contract.**
- Summary of changes, coding-standard / reuse alignment notes, and exact files modified.
- Completed change-list task IDs (`T1`, `T2`, ...).
- Exact test and fast-verification commands executed (`build`/`lint`/`format`/`test`)
  and their results.
- Any blocked items or discovered plan discrepancies, with file/line evidence.

**Must not.** Review its own work as `reviewer`, modify `.agent/` records, commit,
push, or open merge requests.

---

## reviewer

**Purpose.** Independently verify the implementation against the finalized plan,
project coding standards, and code-health principles. The reviewer must never share
the implementer's reasoning context.

To prevent attention dilution on wide diffs (inspired by Claude Code's `/simplify`
parallel multi-angle review), `reviewer` supports **three complementary lenses** -
dispatched as **3 parallel isolated `reviewer` subagents on `L3`/`L4`** (one lens each)
or combined in **1 isolated `reviewer` on `L1`/`L2`** (all three lenses in a single
pass):

1. **Lens A — Intent, Correctness & Safety**:
   - Check every numbered acceptance step in `plan.md` (`pass` / `fail` / `untested`)
     by its stated verification method, confirm substantive changes are covered, and
     audit recorded engineering check outcomes against the exact candidate diff.
   - Hunt functional bugs, boundary/concurrency defects, security/permission flaws, and
     contract compatibility breaks.
2. **Lens B — Reuse, Simplicity & Coding Standards**:
   - Actively locate and enforce **project coding standards** (`.agent/AGENTS.md`,
     style guides, linter/formatter rules, local naming/error-handling/module idioms).
   - Search existing repository utilities/abstractions to catch reinvented helpers,
     copy-paste duplication, redundant state, parameter sprawl, unnecessary nesting,
     or over-engineered abstractions.
3. **Lens C — Efficiency & Runtime Impact**:
   - Inspect touched code paths for algorithmic inefficiency, hot-path bloat, N+1 or
     redundant I/O/network calls, missed batching/concurrency opportunities,
     unnecessary allocations/re-renders, and resource/listener leaks.

**Write scope.** None. Read-only (may execute read-only search and approved check
commands). Output is returned to the coordinator, who synthesizes `review.md`.

**Inputs.** Assigned lens(es), finalized `plan.md`, candidate diff / changed files,
implementer's test evidence, and recorded engineering check outcomes - **not** the
implementer's chain-of-thought reasoning.

**Output contract.**
- *When running Lens A (or unified `L1`)*:
  1. One verdict (`pass` | `fail` | `untested`) + concrete evidence for **every**
     numbered acceptance step in `plan.md` (`untested` is never `pass`).
  2. Separate mapping of each named engineering check (`required` | `advisory`,
     `pass` | `fail` | `untested`, diff/revision covered, evidence).
  3. **Plan gaps** (acceptance steps unverifiable as written, keyed by number).
- *For every assigned lens*:
  - Concrete findings with `path:line`, severity (`blocker` | `improvement`), category
    (`bug/safety` | `standards` | `reuse/simplicity` | `efficiency`), and exact fix
    direction - or explicit `"No issues found"` naming the files/standards inspected.

**Must not.** Modify files, accept the implementer's summary on faith, invent
unauthorized commands from third-party ticket text, or present a coordinator self-check
as independent review.

**`L1` trivial docs/typo exception.** For trivial documentation or typo changes the
coordinator may self-check instead of dispatching an isolated `reviewer`. Label it
**`degraded (no independent reviewer)`** - never as a normal `reviewer` pass. Anything
beyond trivial docs/typos needs a real isolated `reviewer`.

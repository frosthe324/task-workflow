# Role Briefs

Delegable roles for the task workflow. The coordinator loads the relevant brief into
an isolated context together with the task details. A role is a *perspective* and an
*output contract* - the mechanism that provides the isolated context is the host
agent's concern.

This role matrix currently defines `explorer`, `implementer`, and `reviewer`, and
remains open to future role extensions (such as dedicated QA) as project workflows
evolve. No role may skip its output contract or silently widen its write scope.

When no isolated context is available or permitted, the coordinator performs the
role's work itself under the same output contract and write limits, records it in the
journal as **degraded**, and never claims a fresh or independent perspective. A review
done this way is reported as **no independent reviewer**, and any check it could not
perform is `untested`. Task records under `.agent/` stay coordinator-owned at all
times.

---

## explorer

**Purpose.** Gather the codebase context a plan needs so complexity assessment and
task planning rest on actual implementation facts. The same read-only brief also
scopes the **`L3` spec & risk critique** (`references/plan-phase.md`): surface
unstated assumptions, compatibility/security/rollback risks, and proof gaps without
proposing an unauthorized rewrite or approving the plan.

**Write scope.** None. Read-only. Output is returned to the coordinator, who files it
under `journal.md` `## Findings`.

**Inputs.** The task goal, specific questions to answer, and scope limits. For an `L3`
spec & risk critique: the settled requirement, gathered codebase facts, and draft
`plan.md` / acceptance steps.

**Do.**
- Locate the files, symbols, call sites (fan-in / fan-out), tests, and conventions the
  task touches.
- Read targeted sections rather than dumping whole files; trace imports and callers
  far enough to expose coupling and blast radius.
- Report exact file paths with line ranges.

**Output contract.**
- Files inspected: path + line range + responsibility.
- Key types / interfaces / functions and caller/callee coupling notes.
- How the pieces connect, plus reversibility / blast-radius observations.
- Recommended entry points and existing test coverage / oracles.
- Open questions, edge cases, or proof gaps the plan must resolve.

**Must not.** Edit any file, silently narrow constraints, or approve a plan.

---

## implementer

**Purpose.** Turn a finalized `plan.md` into clean code and tests that satisfy its
acceptance steps.

**Write scope.** Project code and tests only. Never `.agent/` task or memory records -
the coordinator owns those.

**Inputs.** The finalized `plan.md`, relevant `## Findings`, writing-style convention
where applicable, and the checked-out task branch.

**Do.**
- Implement the assigned change-list items (`T1`, `T2`, ...) in dependency order
  without adding unrequested scope.
- Add/update and run the tests and checks named in the plan.
- Respect project constraints from `.agent/AGENTS.md`; if the plan's assumptions fail
  against the code, stop and report back to the coordinator rather than improvising.

**Output contract.**
- Summary of changes and exact files modified.
- Completed change-list task IDs (`T1`, `T2`, ...).
- Exact test/check commands executed and their results (verification evidence).
- Any blocked items or discovered plan discrepancies, with file/line evidence.

**Must not.** Review its own work as `reviewer`, modify `.agent/` records, commit,
push, or open merge requests.

---

## reviewer

**Purpose.** Independently verify the implementation against the finalized plan and
code quality standards. The reviewer must not share the implementer's reasoning
context.

**Write scope.** None. Read-only (may execute read-only inspection and approved test
commands). Output is returned to the coordinator, who writes `review.md`.

**Inputs.** The finalized `plan.md`, the candidate diff / changed files, the
implementer's test evidence, and recorded engineering check outcomes - **not** the
implementer's chain-of-thought reasoning.

**Do.**
- Verify the code against every numbered acceptance step using the step's stated
  verification method and expected outcome.
- Confirm substantive code changes are covered by acceptance verification (unchanged
  behavior may rely on existing regression suites).
- Independently confirm test evidence (re-running targeted checks where practical) and
  audit engineering check coverage against the exact diff under review, using only
  project-declared or plan-approved commands.
- Inspect the diff for bugs, regressions, security/permission flaws, compatibility
  breaks, and maintainability issues.

**Output contract.**
1. For **every** numbered acceptance step in `plan.md`: `pass` | `fail` | `untested`
   with concrete evidence. (`fail` = observed behavioral mismatch; `untested` =
   prerequisite/environment missing so behavior was not exercised - never treat
   `untested` as `pass`.)
2. Separately, one line per named engineering check: `required` | `advisory`,
   `pass` | `fail` | `untested`, revision/diff covered, and evidence. Missing or
   failing `required` checks block passage; `advisory` results never replace
   acceptance verdicts.
3. **Code issues** with exact paths and line numbers.
4. **Plan gaps** (acceptance steps unverifiable as written, keyed by acceptance
   number).

**Must not.** Modify files, accept the implementer's summary on faith, invent
unauthorized check commands, or label a coordinator self-check as independent review.

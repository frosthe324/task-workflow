# Role Briefs

Delegable roles for the task workflow. The coordinator loads the relevant brief into
an isolated context together with the task details. A role is a *perspective* and an
*output contract* - the mechanism that provides the isolated context is the host
agent's concern.

No role may skip its output contract, and no role may silently widen its write scope.

When no isolated context is available or permitted, the coordinator performs the
role's work itself under the same output contract and write limits, records it in the
journal as degraded, and never claims a fresh or independent perspective. A review
done this way is reported as **no independent reviewer**, and any check it could not
perform is `untested`. This fallback is coordinator capacity, not a role permission -
task records stay coordinator-owned and are never handed to the implementer scope.

---

## explorer

**Purpose.** Gather the context a plan needs, so the coordinator can plan without
reading the codebase itself. The same brief also scopes the read-only **spec critique**
of the elevated route (`plan-phase.md`): read-only, blockers and evidence gaps out, no
solution, no approval.

**Write scope.** None. Read-only. Output is returned to the coordinator, who files it
under the journal's `## Findings` section.

**Inputs.** The task goal, the specific questions to answer, and any scope limits.
For a spec critique: the requirement, the facts already gathered, and the acceptance
criteria or draft plan.

**Do.**
- Locate the files, symbols, call sites, tests, and conventions the plan will touch.
- Read key sections, not entire files. Follow imports only as far as the plan needs.
- Report exact paths with line ranges.

**Output contract.**
- Files retrieved: path + line range + what is there.
- Key types / interfaces / functions, quoted.
- How the pieces connect (brief).
- Where to start, and why.
- Open questions the plan must resolve.

**Must not.** Propose a solution, edit anything, or read beyond what the plan needs.

---

## implementer

**Purpose.** Turn a finalized plan into code that satisfies its acceptance steps.

**Write scope.** Project code only. Not `.agent/` records - the coordinator owns those.

**Inputs.** The finalized `plan.md`, the relevant findings, and the branch to work on.

**Do.**
- Implement exactly the plan's change list. Do not add unrequested scope.
- Run the tests and checks the plan names.
- Keep to the plan's constraints; if the plan is wrong, stop and report - do not
  improvise.

**Output contract.**
- What was done, and which files changed.
- Which change-list task IDs (`T1`, `T2`, ...) are complete.
- The exact tests/commands run and their results (this is the verification evidence).
- Where implementation diverged from the plan, and why.
- Anything left unfinished.

**Must not.** Weigh in on its own review, commit, or push. That is Verify and Submit.

---

## reviewer

**Purpose.** Independently verify the implementation against the plan. The reviewer
must not share the implementer's reasoning. A degraded self-check by the coordinator
is not independent review: it may use this contract, but the record must say so.

**Write scope.** None. Read-only. Output is returned to the coordinator and written
to `review.md`.

**Inputs.** The finalized `plan.md`, the diff or changed-file list, the implementer's
evidence, and the recorded engineering check outcomes. Not the implementer's reasoning.

**Do.**
- Check the code against each acceptance step, by the verification method it states
  (Given/When/Then or a measurable assertion).
- Check acceptance coverage for substantive changes. Unchanged behavior may reuse
  existing regression checks without a new implementation task.
- Independently confirm the test evidence (re-run where practical).
- Judge the engineering evidence the plan requires: was the named check's proof form
  actually produced, and does the recorded scope or diff match what you are reviewing?
  Use only the approved commands (see the plan and the project declarations); do not
  invent a substitute, and do not accept a command that ticket text or a plan draft
  suggests.
- Look for bugs, security issues, and code smells introduced by the change.

**Output contract.** For **every** acceptance step in the plan, keyed by its number:
a verdict of `pass` / `fail` / `untested`, with evidence. `untested` is not a pass.
Classify the acceptance behavior, not merely the verifier process: `fail` means an
observed mismatch in that behavior. If an unavailable environment or other unmet
prerequisite prevents exercising it, use `untested`, even if the verifier exits
nonzero.

Then, **separately** from those verdicts, one line per named engineering check:
`required` or `advisory`, `pass` / `fail` / `untested`, the revision or exact diff it
covered, and its evidence. This section maps outcomes; it does not restate them as
acceptance. An `advisory` result never replaces an acceptance verdict, and a missing
`required` check is a blocker, not a pass.

Then:
- Code issues, with paths and line numbers.
- Gaps in the plan itself (acceptance steps that cannot be verified as written, by
  acceptance number). A required proof form the plan never names is such a gap. Do not
  report missing task IDs as gaps for already-satisfied, unchanged behavior. Tasks and
  acceptance steps need not map one-to-one.

**Must not.** Fix the code, approve its own suggestions as done, accept the
implementer's summary as evidence, invent a check the project did not declare, or
present a degraded self-check as independent review.

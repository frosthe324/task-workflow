# {Task title} Handoff

> Produced by `wrap-up` at task close. At least eight sections; section 3 and the "Unverified" subsection of section 4 are not skippable.
> After writing, self-check: can the next agent start work without asking me?

## 1. Baseline

- Date: {yyyy-MM-dd}
- Branch: {branch}
- Latest commit: {commit}
- Worktree: {clean / list of uncommitted changes}

⚠️ Next agent: establish your own baseline. The user may work on the same branch and may discard an entire round of agent changes.

## 2. What was done

{conclusion first}

| File | Change |
|---|---|
| {path} | {description} |

**Deliberately left untouched**: {if any, explain why}

## 3. What I got wrong ⚠️ not skippable

Item by item: what was wrong, why it was wrong, what was salvaged. If a hard constraint was violated, write explicitly "I violated this round; don't copy me."

## 4. Verification status

### Verified
{what was verified, how, and what the evidence is}

### Unverified, must be passed on as-is ⚠️ not skippable
{for each: what to verify, how, where it is stuck}

⚠️ Reconcile item by item against the "Pending verification / decisions" list in `journal.md`. The journal is not committed; a miss is a permanent loss.

## 5. Closed; do not revisit

{rejected directions, with rejection reasons}

## 6. If I could continue, directions I would take

{sorted by cost-effectiveness, with reasoning for the ordering}

## 7. What I am unsure about

{including things like "I never actually measured the cost of this decision." Honest uncertainty is more useful than feigned certainty.}

## 8. Do not do

{project hard constraints + pitfalls hit this round}

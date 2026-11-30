# Submit Phase

Commit the verified work + closeout artifacts, publish a **Draft Merge Request** (or
hold locally when requested), and transition task status to **`In Review`**.

Submit runs as the delivery half of the post-confirmation **Wrap-up** step
(`references/wrap-up.md`), covered by the human's local confirmation and closeout
approval.

## Pre-commit gate

Before staging or committing, confirm all four invariants:

1. **Verification holds** - no production or test file differs from what Verify passed
   (or from the delta Verify run at the start of Wrap-up). Only Wrap-up closeout files
   (`CHANGELOG.md`, approved in-repo ADR, git-tracked `.agent/memory/` if applicable)
   may have been added since `review.md`.
2. **No blocking gaps** - `review.md` has `Verdict: pass`, all `required` engineering
   checks passed, and no unresolved blocker remains in `## Pending verification /
   decisions`.
3. **Branch check** - current branch is the task branch (not `master`/`main`, unless
   the human explicitly requested direct trunk commits).
4. **Clean staging scope** - stage only files belonging to this task:
   - verified source and test changes;
   - `CHANGELOG.md` and approved in-repo ADRs written during Wrap-up;
   - `.agent/` files *only* according to the repository's tracking policy in
     `.agent/AGENTS.md` / `.gitignore` (never force-add gitignored `.agent/` scratch
     files, and never sweep unrelated untracked files into the commit).

## Commit on the task branch

If uncommitted task changes exist, create a clean commit (or structured commits
following the repository's commit message convention, e.g. Conventional Commits).
Verify the resulting `HEAD` SHA and `git diff <base>..HEAD` match the intended scope,
and record the committed SHA and base ref in `journal.md`.

Then follow **Track B** (default when human approved full wrap-up/MR delivery) or
**Track A** (when human asked for local-only commit).

---

## Track B — Default: Push, Draft MR, and Status -> `In Review`

1. **Confirm branch range.** Verify `HEAD` contains only the approved task commit(s)
   above the aligned base commit. If unexpected commits exist on the branch, stop and
   confirm with the human before pushing.
2. **Push the task branch** to the target remote (`git push -u <remote> <task-branch>`).
3. **Create a Draft Merge Request / Pull Request** targeting the base branch (using
   host PR/MR tools, `glab mr create --draft`, `gh pr create --draft`, or equivalent):
   - **Always Draft by default** unless the human explicitly asked for a ready MR.
     Never mark an MR ready, approve it, or merge it yourself. If the host/client does
     not support draft MRs, ask the human before opening a non-draft MR.
   - **Overview body**: include Goal, Complexity (`L1`–`L4`), Change summary,
     Verification evidence (engineering checks + acceptance results), and links/IDs to
     the source ticket and any new ADR.
4. **Record in `journal.md` first.** Set `## Status` to `Phase: In Review`, record the
   Draft MR URL and published commit SHA (this is the resume anchor if MR review
   comments arrive later).
5. **Transition task status (`In Progress` / `WIP` -> `In Review`):**
   - **Local board (`.agent/kanban.md`)**: move the entry from `WIP` to `In Review`
     with the Draft MR link (`- [ ] {task-id} {title} — MR: {url}`).
   - **External project/task source** (Jira, Feishu/Lark, Linear, GitHub/GitLab Issues,
     etc.): when the task originated from an external tracker and host tools can read
     and transition its workflow states, transition it from its active state (e.g.,
     `In Progress`) to its review state (e.g., `In Review`). Always inspect the
     tracker's actual available transitions rather than guessing state names; if no
     write tool or permission exists, report the Draft MR link and remind the human to
     flip the external ticket status.

---

## Track A — Local-only commit (no push / no MR)

When the human explicitly asks to keep changes local (e.g., `"commit locally only"` or
a local repository with no remote MR workflow):

- Stop after the local commit above: no `git push`, no MR, no external tracker status
  transition.
- **Local hold (awaiting later push)**: keep the task in `WIP` on `.agent/kanban.md`
  with `(local commit <sha>, push held)` noted in `journal.md`. Later publication only
  needs push + Draft MR + status transition if `HEAD` is unchanged (no re-commit).
- **Direct local completion (no MR workflow)**: if the human confirms the task is
  completely done locally with no MR step, run the **Post-Review Archive** steps in
  `references/wrap-up.md` (`mv` to `completed/`, move board entry to `Completed`).

---

## Optional post-Submit CI & MR review follow-up

- **CI observation**: if desired or available after pushing, check pipeline status on
  the pushed SHA honestly (`pending` stays `pending`, never claimed green prematurely).
  Timebox any check rather than blocking indefinitely.
- **Handling MR review feedback later**: resuming an `In Review` task re-enters the
  earliest phase required by the review comments (`Execute` for code fixes, `Plan` for
  requirement/criteria changes), runs delta `Verify` -> human local confirmation ->
  delta `Wrap-up` (updating memory/ADR/CHANGELOG only if affected) -> `Submit` push to
  update the existing Draft MR.

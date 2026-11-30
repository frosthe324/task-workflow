# Submit Phase

Publish the verified work, or hold it locally, and hand it to the human for review.

Entered only after Verify passes **and the human has decided to proceed**. Passing
Verify is not publication authorization: the authorization is the human's, and it may
cover a stated batch of actions at once - a commit and a push and a draft merge request
- rather than each step separately.

## Before asking for the authorization

Confirm only what gates the decision. Unrelated open items stay where they are:

1. Every prior acceptance still holds - nothing changed after Verify.
2. No plan gap, and no open `## Pending verification / decisions` item that affects
   Verify or the scope being authorized.
3. Every **required** engineering check has passed; advisory results are noted, not
   substituted.
4. Nothing unrelated would ride along in the commit range.

An item that touches neither the proof nor the scope does not block the ask: note it and
carry on. Asking for the authorization is itself not a defect to clear - it is the next
step.

Then state the scope you are asking for:

- the base or target branch the change would publish onto;
- the commits already on the task branch;
- the exact verified diff;
- whether a push and a merge request are included, and whether that merge request is a
  draft.

No commit SHA is claimed for a candidate that is still uncommitted - it does not exist
yet. A resumed or already-committed task states the SHA it has. The publish range is that
base against that diff, and it is part of the authorization: work beyond it is not
covered.

## Then, on both tracks: commit the verified diff

If the verified diff is not committed yet, commit it now on the task branch - exactly
that diff, nothing else. A project-required `CHANGELOG.md` entry is part of that diff and
was verified in Verify; never append one after Verify.

Then read the actual commit and record in the journal: the committed SHA, the base it
sits on, and the steps still held (push, merge request, tracker, CI). Confirm the
publish range - base to that SHA - is the diff Verify passed. If it is not, stop and
return to Verify.

## Track A - local-only hold (no push)

The human may authorize a local commit and stop there. This is a valid Submit outcome,
not a failure:

- The commit above is the end of it: no push, no merge request, no remote CI call, no
  tracker write. The board does **not** move to `In Review`; it stays `WIP` with the hold
  noted. Local work is never presented as being in review.
- Resuming from a hold: take a fresh snapshot, confirm the authoritative revision is
  still the recorded verified SHA, and commit nothing twice. Publishing from a hold needs
  a **new, explicit** authorization - the local-only approval does not grow into one.
- Content that changed materially since that SHA goes back through Verify first, and
  through the earliest phase that needs revision - never straight to publication.

## Track B - authorized publication

An unchanged resume is not a new decision: if the branch tip, the diff and the recorded
SHA all still match, and the authorization already covered this scope, continue from the
recorded step without asking again.

1. Confirm the recorded SHA is still the branch tip. If the branch advanced past the
   authorized range - by a push from elsewhere or by later local commits - those extra
   commits are outside the approval: stop and ask. Never publish additional work under an
   old approval; a new range needs its own authorization and, if its content is material,
   its own Verify.
2. Push the branch - only if the authorization covers the push, and only the commits in
   the authorized publish range.
3. Open the merge request (for GitLab, via `glab` or an equivalent tool), **draft by
   default** where the host or client supports drafts, with the Overview supplied at
   creation: what changed, why, how it was verified, and the acceptance results. Do not
   publish a non-draft merge request under an approval that covered a draft, and never
   mark it ready, approve it, or merge it yourself. If the host or client cannot create a
   draft and the approval covered only a draft, stop and ask the human before opening a
   ready merge request.
4. Record the merge-request link in the journal **before** moving the board entry - the
   link is the resume anchor for the wait that follows. Then move the board entry to
   **In Review**.

## CI, when it exists

CI is an optional, portable contract: read status, do not integrate. Reading it is a
follow-up observation on a published candidate - not pre-Submit proof.

- Read only the known merge request and the known commit. Report the status honestly:
  unknown stays unknown, pending stays pending, never "green".
- Take the minimal evidence needed - the failing job and its log, not a full pipeline
  dump.
- Timebox the wait. If no result arrives, hand the state to the human instead of
  waiting indefinitely or guessing.
- A green pipeline does not retroactively replace a required engineering check that
  Verify never ran. Only tests already approved for the project or the plan, run against
  the candidate commit, count as Verify evidence - a CI read alone does not.
- A retry, a fix, or a re-push needs fresh human approval and a finite limit - for
  example, at most three repair rounds per authorized follow-up. Each round re-enters
  the appropriate phase: code fixed in Execute, criteria fixed in Plan, then Verify and
  publication re-authorized. At the limit, stop and report - do not widen the scope to
  get past it.

## Tracker, when one exists

- Propose the transition only after the merge request exists, and only from the states
  the tracker actually offers. Do not guess a state name.
- Writing to the tracker is an external write: it needs an explicit authorization that
  names that write. A publication approval does not imply it.

## Then

- Track B: the task enters **In Review** - an asynchronous state owned by the human's
  review. The workflow does not block on it. When the human reports the merge request
  approved or merged, run Wrap-up.
- Track A: the task stays in `WIP` with the held steps recorded, until the human
  authorizes the next action. A hold is not a review outcome and not a closeout.

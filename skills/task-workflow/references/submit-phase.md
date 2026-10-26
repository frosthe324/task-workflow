# Submit Phase

Publish the verified work and hand it to the human for review.

Entered only after Verify passes **and the human has decided to proceed**.

## Steps

1. Commit the change on the task branch.
2. Push the branch to the remote.
3. Open a merge request (for GitLab, via `glab` or an equivalent tool) with an
   Overview: what changed, why, how it was verified, and links to the acceptance
   results.
4. Record the merge-request link in the journal - it is the resume anchor for the
   wait that follows - and move the board entry to **In Review**.

## Then

The task enters **In Review** - an asynchronous state owned by the human's review.
The workflow does not block on it. When the human reports the merge request approved
or merged, run Wrap-up.
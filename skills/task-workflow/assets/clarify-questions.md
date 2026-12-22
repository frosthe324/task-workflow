# Clarify Questions

<!-- Terminal-only clarification template: render these questions directly in
     chat/terminal. NEVER write a clarify file into `.agent/tasks/{task}/`. -->
Fallback for the Plan phase **Clarify** step - use it only when the host offers neither
`grill-me` nor `grilling`.

## Rules

- **Hard gate - unblocked frontier only**: model open decisions as a design tree and
  ask **only** decisions whose prerequisites are settled. Before sending a round,
  filter out any downstream question whose relevance or option list depends on an
  unanswered question in this same round and defer it to a later round.
  - *Counter-example (forbidden)*: asking about OAuth callback URLs or token refresh
    policy in the same round as asking whether auth uses API keys or OAuth. Settle the
    upstream choice first; ask branch-specific details only after that branch is chosen.
- **Facts are the agent's job.** Never ask the human anything answerable by reading
  code, configs, tests, docs, `.agent/lessons/`, or `.agent/architecture/` (and
  legacy `.agent/memory/` read-only if present); look it up directly (or via a
  read-only subagent) without blocking independent frontier questions.
- **Iterate in rounds** until the frontier is empty and no material ambiguity is left
  silently assumed. Do not design or implement before the human settles open decisions.

## Format

```markdown
❓ **Q1 - {Question title}**: {concise context}
  - A. {option A}
  - B. {option B}

➡️ **Recommendation**: {option} - {1-line rationale}
```

Number questions `Q1`, `Q2`, ... and options `A.`, `B.`, ... so the human can reply
compactly (`1A 2B`).

# Clarify Questions

<!-- Terminal-only clarification template: render these questions directly in
     chat/terminal. NEVER write a clarify file into `.agent/tasks/{task}/`. -->
Fallback for the Plan phase **Clarify** step - use it only when the host offers neither
`grill-me` nor `grilling`.

## Rules

- Model open decisions as a design tree; ask ONLY the current **unblocked frontier**
  (decisions whose prerequisites are settled). Defer anything that depends on an open
  question of this round to a later round.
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

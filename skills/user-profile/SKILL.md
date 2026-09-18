---
name: user-profile
description: Maintain the global user profile `~/.agents/user-profile.md` - record communication preferences, decision habits, workflow tastes, and environment preferences that relate to "this person" but not to any specific project. Use when `wrap-up` delegates at task close, or when the user says "record my preference", "I'm used to doing it this way", or "default to this from now on". **Project-specific collaboration conventions do not go here - write a project memory case.**
---

# Global User Profile

The user profile lives in a single file: `~/.agents/user-profile.md`. Shared across projects, it records only content **related to the user but project-agnostic**.

## Why a single global file

The same user's preferences are consistent across projects (communication style, decision taste, environment habits). Duplicating them into each project's memory is both hoarding and drift. Project memory handles project judgments; the user profile lives globally so any agent in any project can read it before starting a task.

## When to write

- `wrap-up` delegates at task close - pick out user-level preferences from this round's journal.
- User-triggered: "record my preference", "I'm used to doing it this way", "default to this from now on".

## What to write / what not to write

| Write                                            | Do not write                                          |
| ------------------------------------------------ | ----------------------------------------------------- |
| Communication style (verbosity, explain or not, ask first or proceed) | Project-specific collaboration conventions -> memory case |
| Decision taste (conservative / aggressive, data-driven or not) | Numbers that will expire, current task progress        |
| Workflow preferences (plan mode, subagent strategy) | Code structure, which files changed                  |
| Environment preferences (shell, toolchain, OS habits) | Temporary conventions that only hold for this task  |
| Feedback on agent behavior (what works / doesn't) | Technical judgments unrelated to the user            |

When stuck, ask: **does this still hold in a different project?** If not -> memory case; not here.

## File structure

Organized by topic, with entries under each. Each entry carries a date and source task for traceability:

```markdown
# User Profile

## Communication style
- {yyyy-MM-dd} {source task/session} - prefers terse replies; no flattery
- {yyyy-MM-dd} {source} - disagreements must be voiced directly; do not avoid flaws

## Decision taste
...

## Environment preferences
...
```

## Conflict handling

When a new observation conflicts with an old entry, **the new overrides the old; the old entry is kept and marked "overturned {date}"**. Same root as the memory case rule "trigger context is immutable": overturned old preferences are the evidence for judging "has it changed back?" later.

Judging "is it a real conflict" must be strict: things that look alike but occur in different contexts are two complementary entries, not a conflict.

## Admission threshold

**Three months from now, in a similar context, will this change how I collaborate with the user?** If not, don't write it. Correct-but-empty entries ("respect the user's opinion") carry no value.

Single-instance observations are suppressed first; write only when a second instance appears - same root as the memory case "single-instance suppression".

## When to read

The convention is written into the project `.agent/AGENTS.md` template: an agent reads `~/.agents/user-profile.md` before starting a task or when entering a project. This skill only governs writing; reading is a convention behavior, not repeated here.

---

## Related files

- [`wrap-up` skill](wrap-up) - **delegates to this skill at task close to update the profile.**
- [`handoff` skill](handoff) - session interruption handler; does not interact with user-profile but shares the task directory.
- `~/.agents/user-profile.md` - the profile itself, globally unique.
- [`memory-curation` skill](memory-curation) - project judgments go there; division of labor with this profile.
- `~/.agents/agent-workflow/templates/AGENTS.md` - project template containing the convention to read the profile.


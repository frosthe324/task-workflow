# User Profile

> Absorbed from the former `user-profile` skill. Cross-references were repointed at
> this skill's files. The fixed machine-wide location has since been replaced by a
> project declaration, so this reference no longer assumes one path or one shared file.

The user profile lives in one configured file whose path the project declares in its
`.agent/AGENTS.md`. It records only content **related to the user but
project-agnostic**.

## Why a single file

The same user's preferences are consistent across projects (communication style,
decision taste, environment habits). Duplicating them into each project's memory is
both hoarding and drift. Project memory handles project judgments; the profile keeps
the user-level part once, so an agent reads one file instead of reconstructing
preferences per project.

Where that file lives and whether it is shared are independent choices the project
makes: a location outside the repository or a file inside it, either way, and sharing
across projects is optional. This skill fixes neither. Relative paths resolve from the
repository root; `~` follows the host's home-directory convention.

No declared path, or an unfilled placeholder: skip the profile and, once the task
records exist, note the skip in the journal. Never create a profile implicitly, and
never guess a filesystem location.

## When to write

- The wrap-up phase delegates at task close - pick out user-level preferences from
  this round's journal.
- User-triggered: "record my preference", "I'm used to doing it this way", "default to
  this from now on".

## What to write / what not to write

| Write | Do not write |
|---|---|
| Communication style (verbosity, explain or not, ask first or proceed) | Project-specific collaboration conventions -> memory case |
| Decision taste (conservative / aggressive, data-driven or not) | Numbers that will expire, current task progress |
| Workflow preferences (plan mode, subagent strategy) | Code structure, which files changed |
| Environment preferences (shell, toolchain, OS habits) | Temporary conventions that only hold for this task |
| Feedback on agent behavior (what works / doesn't) | Technical judgments unrelated to the user |

When stuck, ask: **does this still hold in a different project?** If not -> memory
case; not here.

## File structure

Organized by topic, with entries under each. Each entry carries a date and source task
for traceability:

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

When a new observation conflicts with an old entry, **the new overrides the old; the
old entry is kept and marked "overturned {date}"**. Same root as the memory case rule
"trigger context is immutable": overturned old preferences are the evidence for
judging "has it changed back?" later.

Judging "is it a real conflict" must be strict: things that look alike but occur in
different contexts are two complementary entries, not a conflict.

## Admission threshold

**Three months from now, in a similar context, will this change how I collaborate with
the user?** If not, don't write it. Correct-but-empty entries ("respect the user's
opinion") carry no value.

Single-instance observations are suppressed first; write only when a second instance
appears - same root as the memory case "single-instance suppression".

## When to read

The project `.agent/AGENTS.md` template carries the declaration: an agent reads the
declared profile before starting a task or when entering a project. This reference
only governs writing; reading is a convention behavior, not repeated here.

---

## Related files

- [`wrap-up.md`](wrap-up.md) - delegates here at task close to update the profile.
- the user profile file itself, at the location `.agent/AGENTS.md` declares - only a
  configured file, no built-in default.
- [`knowledge.md`](knowledge.md) - project judgments go there; division of labor with
  this profile.
- `assets/AGENTS.md` - project template containing the declaration to read the profile.

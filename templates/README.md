# Agent Workflow Templates

Project scaffolding for the task-based agent coding workflow. Copy these files into a project's `.agent/` directory to adopt the workflow.

## Files

| File | Purpose |
|---|---|
| `AGENTS.md` | Project knowledge map — directory layout, read-before-start checklist, task start steps, skills table. Agent reads this on project entry. |
| `kanban.md` | Project kanban board — Backlog + WIP + Completed (recent 5). Co-maintained by human and agent. |
| `completed-index.md` | Completed-task history skeleton — placed at `.agent/tasks/completed/index.md`. Full log of archived tasks. |
| `plan.md` | Task plan skeleton — goal, change list, verification approach, per-round execution log. |
| `journal.md` | Task journal skeleton — raw observations, failures, detours, and a "Pending verification / decisions" list reconciled at handoff. |
| `handoff.md` | 8-section handoff letter skeleton — produced by `handoff` skill at session interruption. |
| `MEMORY.md` | Memory index skeleton — judgment index with maintenance rules block (health-check triggers, admission threshold, last-check record). |
| `PROMPT.md` | Prompt text for cc-switch distribution (opencode global prompt, pi slash command source). |
| `README.md` | This file — manifest and usage guide. |

## Usage

```bash
# Adopt in a new project
cp -r ~/.agents/agent-workflow/templates/* .agent/

# Edit AGENTS.md — fill in project name, add project-specific conventions
# Initialize kanban — kanban.md is already copied; add backlog items
# Initialize memory store
# (MEMORY.md is already copied; start adding topics as cases are written)
# Initialize completed index
mkdir -p .agent/tasks/completed
cp ~/.agents/agent-workflow/templates/completed-index.md .agent/tasks/completed/index.md

# Start a task
mkdir -p .agent/tasks/{jira-id title}/
cp ~/.agents/agent-workflow/templates/plan.md .agent/tasks/{jira-id title}/
cp ~/.agents/agent-workflow/templates/journal.md .agent/tasks/{jira-id title}/
```

## Relationship to skills

Four skills govern the workflow behavior. They live in `~/.agents/agent-workflow/skills/`, not here.

| Skill | Role |
|---|---|
| `wrap-up` | Task completion: reads journal, triages into memory + profile, archives, updates kanban + index. |
| `handoff` | Session interruption: baseline + read journal + write handoff.md. |
| `memory-curation` | Memory store specialist: case format, admission threshold, dedup, health checks. |
| `user-profile` | Global user profile maintainer (`~/.agents/user-profile.md`). |

Templates define **structure**; skills define **behavior**. Templates are static skeletons — copy and customize. Skills are loaded on trigger — do not copy into the project.

## Distribution

- Templates are static files, managed manually via `cp -r`.
- Skills are managed via cc-switch (UI toggle per agent).
- The prompt text for cc-switch distribution lives in `PROMPT.md` (this directory).
- pi slash command: `~/.pi/agent/prompts/workflow.md` is a pi slash command version of `PROMPT.md`. Invoke with `/workflow` in pi.

## Changelog

| Date | Change |
|---|---|
| 2026-09-08 | Initial creation: 5 skeletons (AGENTS/plan/journal/handoff/MEMORY) + README + PROMPT |
| 2026-09-15 | Slimmed AGENTS.md template. Added pi slash command (`workflow.md`). Added PROMPT.md. |
| 2026-09-15 | Renamed to "Task-Based Agent Coding Workflow". Split `handoff` skill from `wrap-up`. |
| 2026-09-15 | Added kanban (`kanban.md`) + completed index (`completed-index.md`). Added wrap-up step 7. Moved all files to `~/.agents/agent-workflow/` (skills + templates). |

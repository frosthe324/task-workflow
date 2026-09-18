# Task-Based Agent Coding Workflow

A reusable, agent-agnostic workflow for AI-assisted coding. Organizes work into tasks, distills experience into project memory, and maintains a global user profile — all through four skills and a set of project scaffolding templates.

## What's inside

```
skills/              # 4 skills (agent-agnostic, pure markdown)
├── handoff/         # session interruption handler
├── wrap-up/         # task completion orchestrator
├── memory-curation/ # project memory store specialist
└── user-profile/    # global user profile maintainer

templates/           # 9 project scaffolding files
├── AGENTS.md        # project knowledge map skeleton
├── PROMPT.md        # prompt text for cc-switch / global prompt distribution
├── README.md        # template manifest
├── kanban.md        # project kanban board skeleton
├── completed-index.md # completed-task history skeleton
├── plan.md          # task plan skeleton
├── journal.md       # task journal skeleton
├── handoff.md       # 8-section handoff letter skeleton
└── MEMORY.md        # memory index skeleton

locales/zh/          # Chinese variant (mirrors skills/ + templates/)
```

## Skills

| Skill | Trigger | Produces |
|---|---|---|
| `handoff` | session about to end, task unfinished | `handoff.md` |
| `wrap-up` | task validated and finished | memory cases + profile updates + archived dir + kanban update |
| `memory-curation` | delegated by wrap-up, or standalone | case + MEMORY.md index |
| `user-profile` | delegated by wrap-up, or standalone | `~/.agents/user-profile.md` updates |

## Quick start

### Adopt in a new project

```bash
cp -r templates/* .agent/
# Edit .agent/AGENTS.md — fill in project name, add project-specific conventions
```

### Install skills for agent discovery

Skills are pure markdown. Any agent that can read files can consume them. For opencode/cc-switch:

```bash
# Copy to opencode skill discovery path
for s in handoff wrap-up memory-curation user-profile; do
  mkdir -p ~/.agents/skills/$s
  cp skills/$s/SKILL.md ~/.agents/skills/$s/SKILL.md
done
```

### Distribute prompt text

`templates/PROMPT.md` is a self-contained prompt fragment for cc-switch or manual AGENTS.md editing. For pi, it can be wrapped as a slash command with a frontmatter block.

## Agent-agnostic design

- No hard tool names — skills say "invoke via the host agent's skill mechanism; if unavailable, read SKILL.md"
- No `allowed-tools` frontmatter — works with any agent
- Portable scripts — uses `rg` (ripgrep), cross-platform
- VCS-agnostic — git baseline check has non-git fallback
- Pure markdown — any agent that reads files can use it

## Language

English is the default. Chinese variant in `locales/zh/`.

## License

MIT

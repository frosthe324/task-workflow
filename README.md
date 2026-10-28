# Task-Based Agent Coding Workflow

A reusable, agent-agnostic workflow for AI-assisted coding. It organizes work into
tracked tasks, moves each through a fixed set of phases, distills experience into
project memory, and archives finished work - all delivered as a single portable skill.

## What's inside

```
skills/task-workflow/
├── SKILL.md          # entry point: the phase state machine and the preflight gate
├── references/       # phase and role detail, loaded on demand
│   ├── roles.md               # explorer / implementer / reviewer briefs
│   ├── plan-phase.md
│   ├── execute-phase.md
│   ├── verify-phase.md
│   ├── submit-phase.md
│   ├── wrap-up.md
│   ├── handoff-notes.md
│   ├── knowledge.md           # project memory store maintenance
│   └── user-profile.md        # global user profile maintenance
└── assets/           # project scaffolding templates (copied into a project)
    ├── AGENTS.md
    ├── kanban.md
    ├── plan.md
    ├── journal.md
    ├── review.md
    ├── MEMORY.md
    └── completed-index.md

locales/zh/           # Chinese variant, mirroring skills/task-workflow/
```

## The phases

```
Plan -> [preflight] -> Execute -> Verify -> Submit -> (In Review) -> Wrap-up
```

| Phase | What happens | Artifact |
|---|---|---|
| **Plan** | clarify with the human, decide whether to explore, explore if needed, draft and finalize the plan. No project code is touched. | `plan.md` |
| **Preflight** | the gate into Execute: repository present, worktree clean, branch in place, plan finalized. | - |
| **Execute** | implement the finalized plan and run its tests. | code + journal |
| **Verify** | independent review against the plan's acceptance steps. | `review.md` |
| **Submit** | commit, push, open the merge request. | MR link (journal) |
| **In Review** | asynchronous; the human reviews the merge request. Tracked on the board. | - |
| **Wrap-up** | distill experience into memory, archive the task. | memory + archive |

Phases are **re-enterable**; there are no hardcoded back-edges. When work must be
redone, the coordinator picks the earliest phase that needs revision.

## The roles

The main agent is the **coordinator** and the only interface to the human. It may
delegate to three roles, each defined as a brief (not an agent definition):

| Role | Purpose | Write scope |
|---|---|---|
| explorer | gather plan-ready context | read-only |
| implementer | implement the plan | project code |
| reviewer | independent verification | read-only |

Small tasks may be done entirely by the coordinator; the workflow is scalable.

## Quick start

### Adopt in a new project

```bash
cp skills/task-workflow/assets/* .agent/
# Edit .agent/AGENTS.md - fill in the project name, add project-specific conventions
```

### Install the skill for agent discovery

```bash
node scripts/install.mjs --dry-run   # show what would happen
node scripts/install.mjs             # install or refresh, and retire superseded copies
node scripts/install.mjs --check     # verify: one copy, no drift
```

The single install path is `~/.agents/skills/task-workflow/`. It is the
vendor-neutral Agent Skills location, so agents other than the one you happen to be
using discover it too. A skill is a directory containing `SKILL.md` plus bundled
files; any agent that can read files can use it. Consult your agent's documentation
for where it discovers skills.

**Install it once, from one path.** The same skill found under two discovery paths is
a name collision, not redundancy. `--check` fails if a second copy exists.

**There is one skill here, not five.** Memory maintenance, the user profile, handoff
notes and wrap-up are `references/` inside `task-workflow`; do not install them
separately. `scripts/install.mjs` retires those older standalone copies into
`~/.agents/skill-backups/` if it finds them.

## Agent-agnostic design

- **No hard tool names.** The skill describes capabilities, not tools. Delegation,
  exploration, and review are roles and output contracts; how an isolated context is
  provided is the host agent's concern.
- **Roles are briefs, not agent definitions.** No dependency on any vendor's
  sub-agent format.
- **Pure Markdown + templates.** Artifacts are plain files; the store is a directory
  tree.
- **Portable scripts.** Where the workflow uses shell, it uses cross-platform tools.
- **VCS-agnostic.** The preflight gate has a documented non-repository path.

## Language

English is the default. A Chinese variant mirrors the skill in `locales/zh/`.

## License

MIT - see [`LICENSE`](LICENSE).

Changes are recorded in [`CHANGELOG.md`](CHANGELOG.md).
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
│   ├── prepare-phase.md
│   ├── plan-phase.md
│   ├── execute-phase.md
│   ├── verify-phase.md
│   ├── submit-phase.md
│   ├── wrap-up.md
│   ├── handoff-notes.md
│   ├── knowledge.md           # project memory store maintenance
│   └── user-profile.md        # user profile maintenance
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

The task has six user-facing stages. Prepare establishes the task context and
baseline before board or task-record writes. Existing tasks follow the separate
[resume path](skills/task-workflow/SKILL.md#entry) without repeating Prepare.
Clarify is the first step of Plan. Wrap-up groups the internal Submit phase, the
asynchronous In Review state, and final Wrap-up. The phase names recorded in
`journal.md` and the Preflight gate are unchanged; Verify now also gates on the required
engineering evidence, not on the acceptance review alone.

```mermaid
flowchart TD
    START{"New or resumed task?"}
    START -->|New| PREPARE["Prepare: read the task source, verify the baseline, take the board task"]
    START -->|Resume| RESUME["Take a local snapshot; re-enter the phase in journal.md"]
    PREPARE --> CLARIFY["Clarify: check facts and identify open decisions"]
    CLARIFY -->|Open decisions| ASK["Ask the human with a recommendation"]
    ASK --> CLARIFY
    CLARIFY -->|Requirements settled| PLAN["Plan: explore as needed and draft the plan"]
    PLAN --> AGREED{"Human agrees and plan is final?"}
    AGREED -->|Revise plan| PLAN
    AGREED -->|New ambiguity| CLARIFY
    AGREED -->|Yes| PREFLIGHT["Preflight: check VCS, worktree and task branch"]
    PREFLIGHT -->|Pass| EXECUTE["Execute the plan and record evidence"]
    EXECUTE --> VERIFY["Verify: engineering checks + independent acceptance review"]
    VERIFY -->|Rework needed| REWORK["Re-enter the earliest phase that needs revision"]
    VERIFY -->|Acceptance steps and required engineering checks pass, no plan gaps| PROCEED{"Human authorizes publication or a local-only commit?"}
    PROCEED -->|Authorized| SUBMIT
    subgraph WRAP_UP["Wrap-up"]
        SUBMIT["Submit: commit the verified diff if not yet committed"]
        SUBMIT -->|Local-only hold| HOLD["Hold: record SHA and the steps held"]
        HOLD -->|Later explicit authorization| PUBLISH
        SUBMIT -->|Publication authorized| PUBLISH["Publish: authorized push and draft MR"]
        PUBLISH --> REVIEW["In Review: wait for human review"]
        REVIEW -->|Human reports approval or merge| ARCHIVE["Distill lessons and archive"]
    end
```

| Stage | What happens | Artifact |
|---|---|---|
| **Prepare** | Read the declared task source and record a verified baseline - read-only, and before any board or record write. Then take or authorize the board task. On resume: take a local snapshot and read the journal phase. | task directory + journal |
| **Clarify** | Investigate facts first. Ask the human only for unresolved decisions, with a recommendation. Do not guess missing requirements. | decisions in journal |
| **Plan** | Explore as needed, then draft and finalize the plan with the human. Do not edit project code. | `plan.md` |
| **Execute** | Pass Preflight, implement the finalized plan, and run its checks. | code + journal |
| **Verify** | Run the declared engineering checks and have every acceptance step verified independently, as two separate tracks. | `review.md` |
| **Wrap-up** | With human authorization, publish the work as a draft MR - or hold the commit locally and record the steps held. Only after the human reports MR approval or merge: distill lessons and archive. | MR link + memory + archive |

Preflight is a gate into Execute, not a stage. A blocked gate does not advance.
When work must be redone, the coordinator picks the earliest phase that needs
revision. If the session ends before the task is done, write handoff notes in
`journal.md`; do not archive it.

A local-only commit is a valid Submit outcome, not a review state: nothing is
published, the board stays in `WIP`, and Wrap-up waits for the human's report. Resuming
from the hold publishes without committing again.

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

## Dependencies

| Tool or skill | Used for | When needed |
|---|---|---|
| `git` | Inspect status and history, fetch an exact declared remote ref, commit and push. | Git projects only. |
| `glab` | Open GitLab merge requests. | GitLab publication only; an equivalent client can be used. |
| `ls`, `grep`, `rg` | Inspect candidate files, search content, and check references. | Shell examples; equivalent host tools can be used. |
| `basename`, `sed`, `sort` | Normalize paths and deduplicate results in memory-check examples. | Only when running those shell examples. |
| `cp`, `mv` | Copy scaffolding and move completed task directories. | Shell examples; equivalent file operations can be used. |
| `node` (Node.js) | Run `scripts/install.mjs`. | Only when using the installer, not when running the skill. |
| `grill-me`, `grilling` | Guide clarification, in that preference order. | Optional; use built-in clarification rounds if neither is available. |
| `caveman` | Style internal task and memory records. | Optional; fall back to the project writing style. |

No Jira or Confluence connector is bundled or required by the skill. Prepare can
use a declared tracker through an existing read tool, the local board, or
requirements the human supplies.

## Agent-agnostic design

- **Portable contracts.** The skill specifies capabilities and outputs. Named
  tools are examples or optional integrations; the host supplies delegation and
  isolation.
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
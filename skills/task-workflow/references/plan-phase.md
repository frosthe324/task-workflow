# Plan Phase

Turn a prepared task into an actionable, verified `plan.md` grounded in both the
requirements and the actual codebase implementation. No project code is modified in
this phase.

Artifact: `plan.md`. Execute may not begin until `plan.md` carries a `Complexity`
rating and `Status: final`.

## Design principle: minimize unnecessary human interruption

Interrupt the human **only** where human judgment materially changes the outcome:

- **Ask** when requirements or constraints are ambiguous (**Clarify**), when complexity
  is `L2` or `L3` (**Plan refinement & sign-off**), or when complexity hits `L4`
  (**Architectural escalation**).
- **Do not ask** permission to explore the codebase, and **do not pause** for plan
  approval on unambiguous **`L1`** tasks once `plan.md` passes the consistency check.

Re-entry into Plan after Execute or Verify reuses the same rules: reopen only the
affected questions, preserve settled decisions that still hold, and re-confirm with
the human if scope, acceptance criteria, or a `L2`+ plan changed.

## Steps

### 1. Clarify (never guess missing requirements)

Settle what the task actually requires before designing the solution:

- **Investigate facts yourself first.** If a question can be answered by reading the
  repository, configs, tests, or `MEMORY.md`, inspect the code rather than asking the
  human.
- **Zero-guessing rule.** When task context leaves unresolved functional, behavioral,
  boundary, or product decisions, **never guess**. Prefer a host clarification skill
  if available (`grill-me`, then `grilling` - read the skill via the host's skill
  mechanism without hardcoded paths). If neither is offered, ask concise structured
  questions directly, each with a recommended option and brief rationale. Iterate in
  rounds until material ambiguities are settled.
- **Fast pass when clear.** If the task source and repository facts leave no material
  ambiguity, record that requirements are clear and move straight to Step 2 without
  inventing questions.

### 2. Explore the codebase automatically

Read the implementation context *before* judging complexity or drafting steps - never
rate complexity or write a plan blind, and do not ask the human whether to explore:

- **Obvious narrow scope** (1–2 known files, clear target symbol): the coordinator may
  read the target files and tests directly, switching to an isolated `explorer` if hid-
  den coupling appears.
- **All other tasks**: load the `explorer` brief (`references/roles.md`) into an
  isolated read-only context to locate touched files, symbols, call sites, existing
  tests, and conventions. File the output under `journal.md` `## Findings`.

### 3. Assess Complexity (`L1`–`L4`)

Combining settled requirements with actual codebase findings, evaluate **five
scientific software-engineering indicators** (grounded in empirical PR/SWE-bench
change metrics, Martin's package coupling, blast-radius/reversibility theory, Cynefin
problem domains, and test-oracle readiness):

1. **Structural Dispersion (Patch Footprint & Hops)** - how scattered the change is:
   single file/hunk vs. multi-file within one module vs. cross-cutting hops across
   layers or subsystems (`UI -> API -> Service -> DB`).
2. **Dependency Coupling ($C_a$ / $C_e$)** - *afferent coupling ($C_a$)*: whether
   modified symbols are isolated leaves or high-fan-in shared interfaces/utilities
   depended on by many callers; *efferent coupling ($C_e$)*: external services,
   cross-module protocols, or third-party boundaries involved.
3. **Blast Radius & Reversibility (Two-Way vs. One-Way Door)** - worst-case failure
   domain and rollback cost: easily reverted internal logic (*two-way door*) vs.
   authentication/permissions, security boundaries, breaking public API/data contracts,
   schema/data migrations, or stateful rollouts that are costly or unsafe to roll back
   (*one-way door*).
4. **Cognitive & Determinism Domain (Cynefin)** - nature of cause and effect:
   deterministic known pattern (*Clear*) vs. multi-step analytical tracing across
   components (*Complicated*) vs. concurrency, race conditions, async state
   choreography, or emergent cross-system interactions (*Complex*).
5. **Verification Oracle Readiness** - how directly correctness can be proved:
   existing deterministic unit/regression suite at hand vs. new integration/regression
   tests to build vs. missing, non-deterministic, or hard-to-automate verification
   oracles.

Converge those five indicators into **one single Complexity Level**:

| Level | Profile across the 5 indicators | Governance & human gate |
|---|---|---|
| **`L1` — Low** | 1–2 files in one module; low $C_a$/$C_e$ (leaf/internal); local blast radius & two-way door; *Cynefin: Clear*; deterministic test oracle ready. | Draft `plan.md` -> run consistency check -> **auto-finalize (`Status: final`)** -> proceed directly to Execute. |
| **`L2` — Medium** | Multi-file within 1–2 modules or internal interface extension; moderate coupling; reversible via standard revert; *Cynefin: Complicated*; verifiable with unit/integration tests added in plan. | Draft `plan.md` -> **human review & approval required** (iterate in rounds if needed) before `Status: final`. |
| **`L3` — High** | Cross-cutting multi-layer change, high-$C_a$ shared core/public contract, *Cynefin: Complex* (concurrency/state sync), **or any One-Way Door** (auth/permissions, public contract break, data/schema migration, hard rollback). | Run read-only **spec & risk critique** -> draft `plan.md` -> **multi-round human refinement & approval required** before `Status: final`. |
| **`L4` — Extreme** | Architectural overhaul, cross-repo/systemic redesign, conflicting hard constraints, unmapped legacy blast radius, or critical path lacking any viable verification oracle. | **Escalate directly to the human.** Present complexity triggers, trade-offs, and task-splitting options; wait for human direction before planning execution. |

**High-risk floor rule**: Any credible One-Way Door trigger (auth/permission boundary,
breaking public contract, destructive or stateful migration, unsafe rollback) floors
the task at **`L3` minimum**, even if only a few lines change. Never average a
high-consequence risk down to `L1` or `L2`.

Record the chosen level and a compact 1–3 line justification across the triggering
metrics in both `plan.md` (`> Complexity: L2 — ...`) and `journal.md` `## Decisions`.

### 4. Escalate on `L4`, or run read-only Spec Critique on `L3`

- **If rated `L4`**: Stop before drafting an execution plan. Do **not** spawn
  speculative multi-agent debates or invent extra planning roles. Report to the human:
  1. Which metrics triggered `L4` (with concrete file/architecture evidence);
  2. Candidate architectural options or a proposed breakdown into smaller `L2`/`L3`
     sub-tasks;
  3. The exact human decisions needed to proceed.
- **If rated `L3`**: Before finalizing with the human, run a read-only **spec & risk
  critique** in an isolated context using the `explorer` brief (`references/roles.md`):
  pass the requirement, gathered facts, and draft plan/acceptance criteria to audit
  unstated assumptions, edge cases, contract compatibility, security, rollout/rollback,
  and proof gaps. Fold resolved findings into `plan.md` and surface open trade-offs to
  the human. (If isolation is unavailable, run the same audit as a documented
  `degraded` self-critique and surface all open blockers to the human.)

### 5. Draft `plan.md` and pass the Plan Gate

Draft `plan.md` in the required shape below, then apply the complexity gate:

- **`L1`**: Run the consistency check below, fix any gap, set `Status: final`, record
  the auto-finalization in `journal.md`, and continue straight into Preflight and
  Execute.
- **`L2` / `L3`**: Present `plan.md` (highlighting complexity rationale, key design
  choices, and verification strategy) to the human. Expect and support **multi-round
  iteration** until the plan is polished and the human explicitly approves it as a
  whole. Run the consistency check and set `Status: final` only after human approval.

## `plan.md` required shape

- **Header metadata** - `Source`, `Created`, `Complexity` (`L1`–`L4` + metric summary),
  and `Status` (`draft` | `final`).
- **Goal** - one sentence.
- **Change list** - one line per step, each with a stable ID (`T1`, `T2`, ...) naming
  the files/symbols it touches and `depends:`. Execute follows dependency order and
  ticks items off; the journal cites task IDs.
- **Tests** - what tests/checks will be added or run (including declared project checks
  from `.agent/AGENTS.md`) and the proof form each acceptance step relies on (failing-
  then-passing regression for behavioral changes where feasible; existing regression
  for mechanical refactors; explicit substitute evidence when automation is infeasible).
- **Acceptance steps** - numbered list, each independently verifiable with verification
  method and expected outcome. Prefer **Given / When / Then** for behavioral changes,
  and measurable assertions for static, config, metric, or docs changes. Aspirational
  phrases ("works properly") are invalid.
- **Spec delta** (optional) - `ADDED` / `MODIFIED` / `REMOVED` notes when the task
  alters durable documented behavior; descriptive only.

A plan without verifiable acceptance steps cannot be marked `Status: final`.

## Consistency check (before `Status: final`)

1. Every acceptance step is verifiable as written, and every substantive change in the
   change list is covered by at least one acceptance step.
2. Every `depends:` references a valid task ID with no self-dependency or cycle.
3. Acceptance steps and design choices do not contradict `.agent/AGENTS.md` constraints
   or valid judgments in `MEMORY.md` (investigate stale memory against current code).
4. Complexity rating in `plan.md` matches `journal.md` `## Decisions` and aligns with
   the planned delegation strategy.

# {Task title}

> Source: {external task URL/ID, prompt, or local kanban}
> Created: {yyyy-MM-dd}
> Complexity: {L1 | L2 | L3 | L4} — {1-line justification across dispersion / coupling / reversibility / Cynefin / oracle}
> Status: draft | final        <!-- L1 auto-finalizes after check; L2+ require human approval before "final" -->

## Goal

{one sentence}

## Change list

<!-- One line per step. IDs are stable; the journal references them. Implement follows
     dependency order, not ID values, and aligns with project coding standards. -->
- [ ] T1 - {task} - files: `{path}` - depends: -
- [ ] T2 - {task} - files: `{path}` - depends: T1

## Tests

<!-- Include fast repository verification channels (build, typecheck, test, lint,
     format / prettier), checks declared in `.agent/AGENTS.md`, and task-specific tests.
     State the proof form each acceptance step uses: failing-then-passing regression for
     behavioral work (when feasible), or existing regression suite for mechanical work.
     Where automation is infeasible, state the exception and substitute evidence. -->
{fast verification commands + task-specific tests to add/run}

## Acceptance steps

<!-- Numbered and independently verifiable. Behavioral steps use Given/When/Then;
     other work (metrics, static/config/docs checks) states a measurable assertion.
     Each step names its verification method and expected outcome, so Verify can
     pass/fail it. A plan with no verifiable acceptance steps cannot be finalized. -->
1. Given {precondition}, when {action}, then {observable outcome} - verify by {method}.
2. {assertion} - verify by {method} - expect {outcome}.

## Spec delta (optional)

<!-- Only when this task changes durable behavior or standards documented elsewhere in
     the project. Descriptive notation for this task record; delete if not needed. -->
- ADDED: {new behavior or rule}
- MODIFIED: {old -> new}
- REMOVED: {what is dropped, and why}

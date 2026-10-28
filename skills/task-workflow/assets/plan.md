# {Task title}

> Jira: {link, if any}
> Created: {yyyy-MM-dd}
> Status: draft | final        <!-- Execute may not start until this reads "final" -->

## Goal

{one sentence}

## Change list

<!-- One line per step. IDs are stable; the journal references them. Execute follows
     dependency order, not ID values. -->
- [ ] T1 - {task} - files: `{path}` - depends: -
- [ ] T2 - {task} - files: `{path}` - depends: T1

## Tests

{what will be added or changed, and how it will be run}

## Acceptance steps

<!-- Numbered and independently verifiable. Behavioural steps use Given/When/Then;
     other work (metrics, static/config/docs checks) states a measurable assertion.
     Each step names its verification method and expected outcome, so Verify can
     pass/fail it. A plan with no verifiable acceptance steps is not ready to finalize. -->
1. Given {precondition}, when {action}, then {observable outcome} - verify by {method}.
2. {assertion} - verify by {method} - expect {outcome}.

## Spec delta (optional)

<!-- Only when this task changes durable behaviour or standards the project documents
     elsewhere. Descriptive notation for this task record; it triggers no automatic
     promotion or separate write-back. Delete this section if not needed. -->
- ADDED: {new behaviour or rule}
- MODIFIED: {old -> new}
- REMOVED: {what is dropped, and why}

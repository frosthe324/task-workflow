---
type: adr
# status: draft | stable | deprecated (proposed -> draft, accepted -> stable, superseded -> deprecated)
status: stable
tags: []
# superseded_by: <path> (only when status: deprecated)
---

# ADR-{NNNN}: {Decision title}

> Date: {yyyy-MM-dd}
> Supersedes: {ADR-NNNN, or omit this line if none}

<!-- Filename: .agent/architecture/adr/{NNNN}-{kebab-case}.md
     (or project-mapped ADR path, honoring the target repo's ADR numbering convention).
     Only when accepted as `status: stable` (never for `status: draft`): update
     ARCHITECTURE.md Active Roster and any matching {topic}.md view in the same batch,
     and when superseding an old ADR set the old ADR's frontmatter to
     `status: deprecated` + `superseded_by: <this-adr-path>`. -->

## Context

{Problem, constraints, and forces driving this architectural decision.}

## Decision

{Concrete choice made and its binding boundaries.}

## Consequences

- Positive: {benefits enabled}
- Trade-offs / risks: {costs, constraints, or follow-up work accepted}

## Alternatives considered

- {Option A} - rejected because {reason}
- {Option B} - rejected because {reason}

---
type: architecture
# status: stable | deprecated
status: stable
tags: []
# superseded_by: <path> (only when status: deprecated)
---

# {Topic} Architecture

<!-- Current-state projection view for a single architectural topic.
     Filename: .agent/architecture/{topic}.md (or project-mapped architecture path).
     Sync in the same batch only when an ADR for this topic is accepted as
     `status: stable` (never for `status: draft`), including removing any ADR it
     supersedes; check for code drift against Scope & Anchors in Verify / Wrap-up. -->

## Scope & Anchors

<!-- Fixed bullet list of repo paths/globs (machine-readable for drift checks & TF-1).
     Format: `- \`path/or/glob\` - {boundary note}` -->
- `{src/module/**}` - {what this module owns}
- `{path/to/contract.ext}` - {boundary note}

## Current State

{Concise description of how this area works today - invariants, data flow, key boundaries.}

## Active Decisions

<!-- Links to active (`status: stable`) ADRs projected into this view.
     When an ADR is superseded, remove the old decision here and link its replacement. -->
- [ADR-{NNNN}: {Decision title}](adr/{NNNN}-{kebab-case}.md) - {1-line effect on current state}

## Out of Scope / Non-Goals

- {Explicit boundary or deferred concern this subsystem does not own}

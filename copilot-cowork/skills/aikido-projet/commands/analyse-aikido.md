---
description: Audit an AI-KIDO Memory Bank for structural, navigational, RACI and consistency issues and propose corrections. Do NOT use for source-code truth checks or project analysis.
hosts: all
---

# /analyse-aikido

## Fiche

Audit the existing Memory Bank against applicable STANDARD or LIGHT rules.
Provide evidence and, with approval, correct `gen/` and synchronize navigation
and `AGENTS.md` without overwriting unrelated content. Do not change
`hard_points/` during this audit. Missing evidence is not compliance.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Usage

`/analyse-aikido [--dry-run | --report-only | --sync-agents]`

- `--dry-run`: analyze and preview changes; write nothing, including reports.
- `--report-only`: report findings without correcting files; save a report only
  when writing is permitted.
- `--sync-agents`: restrict inspection and approved changes to `AGENTS.md`
  synchronization and its necessary sources.
- Default: audit, propose corrections and apply only those approved.

## Procedure

1. Determine mode, mono/multi-project context and applicable rules from the
   [hard points](.aikido/hard_points/ai-kido.md); constrain discovery to the relevant Memory
   Bank and use scope-first and the Kimono capability gate. Inventory
   `gen/`, hard points, links, metadata and role distribution with
   [explore-bank](.aikido/hard_points/agents/agent-aikido-explore-bank.md) where available or
   report a scoped direct fallback. Do not treat personal `spec/` as an input
   unless explicitly activated.
2. Audit entry point and navigation, theory/practice placement, applicable
   category-specific line limits and exceptions, tree depth and branching,
   frontmatter, reciprocal links, indexes and RACI ownership. Check actual
   sources and link targets; report inaccessible or unchecked items
   separately. Use [validator](.aikido/hard_points/agents/agent-aikido-validator.md) for
   bounded file batches when available, and
   [raci-delegator](.aikido/hard_points/agents/agent-aikido-raci-delegator.md) for placement
   recommendations. Do not assume blanket exemptions for critical files.
3. Identify terminology, architectural and source contradictions; consult
   [truth-evaluator](.aikido/hard_points/agents/agent-aikido-truth-evaluator.md) when
   available. Record affected files, evidence, severity, authority,
   uncertainties and recommended resolutions. Preserve unresolved decisions
   for the user rather than choosing an unsupported interpretation.
4. Compare `AGENTS.md` with the project entry point, personas, use cases and
   RACI. Propose only necessary synchronization, keeping its link-based
   interface and unrelated content. In `--sync-agents` mode, skip unrelated
   audit and gap-population phases.
5. Present a final gap list and a preview of proposed corrections, moves,
   splits, index and interface updates. In default or `--sync-agents` mode,
   ask for approval before any write, especially moves or replacements.
   Apply only approved, in-scope changes; retain project context, traceability
   and reciprocal navigation. Do not create a separate analysis directory.
6. Validate changed files and affected links using available permitted
   capabilities. Report actual checks, counts, failures and unchecked rules;
   never assert a global compliance score or token savings without measured
   evidence. If the user approves population after the final gap report,
   invoke [bank-populate](.aikido/hard_points/agents/agent-aikido-bank-populate.md) with the
   confirmed gaps and sources; otherwise retain them in the report.
7. Summarize findings, changes actually applied, residual conflicts, gaps,
   validation and next actions. Except in dry-run, when authorized, save a
   uniquely named report under `.aikido/spec/audit-aikido-<date>.md` without
   overwriting an existing file; otherwise return it and state the limitation.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

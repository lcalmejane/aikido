---
description: Analyze selected project code, documentation and configuration to enrich AI-KIDO Truth Tables. Do NOT use for a Memory Bank compliance audit or documentation-only truth check.
hosts: all
---

# /analyse-project

## Fiche

Analyze an existing project's selected sources and propose evidence-backed
updates to `.aikido/gen/`. Distinguish observed implementation, intended
behavior and configuration; resolve contradictions with the user. Preserve
existing content and apply only approved changes.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Configuration and plan

1. Ask for the analysis nature:
   1. global overview;
   2–5. architectural C1, C2, C3 or C4;
   6–10. general stack, backend, frontend, infrastructure or security;
   11–14. functional overview, business domain, use cases or workflows;
   15–18. UML2, RUP, Agile or DevOps.
2. Ask depth: 1 survey, 2 standard, 3 in-depth or 4 expert. Recommend
   sources appropriate to the choice and let the user select code, docs,
   configuration, a combination or explicit paths. Do not silently include
   private Task Store data or personal `spec/`.
3. Resolve the most specific existing plan under
   [analysis plans](.aikido/hard_points/system/analyse/plans/README.md): subtype, then
   category, then generic depth plan. Follow that index's category and depth
   names (`survol`, `standard`, `approfondi`, `expert`), not translated
   filenames. Verify the selected file exists; stop and report if none exists.
   Present its strategy, sources, agents and selection rationale; offer
   details, a different configuration, a generic fallback or
   `/create-analyse-plan`. Proceed only after the user approves the plan.

## Analysis and integration

4. Apply scope-first and the Kimono capability gate. Inventory existing
   concepts, techniques, use cases, personas and applicable RACI
   specifications. Ask whether to use the detected organization; if none
   exists, offer flat organization, `/init-raci-aikido` or a temporary
   organization. Report inaccessible sources and incomplete coverage.
5. Execute the approved plan over selected sources using
   [explore-code](.aikido/hard_points/agents/agent-aikido-explore-code.md) when available.
   For deeper or complex cross-scope work, use
   [explore-all](.aikido/hard_points/agents/agent-aikido-explore-all.md) if authorized and
   useful; otherwise perform scoped direct retrieval. Extract cited modules,
   classes, dependencies, technology versions, operational configuration,
   public interfaces and supported patterns, without inventing relationships.
6. Compare implementation, documentation, configuration and existing
   tables. For each material contradiction, show the sources and ask whether
   to follow the evidence from code, documentation, configuration or existing
   tables, or consult
   [truth-evaluator](.aikido/hard_points/agents/agent-aikido-truth-evaluator.md). Respect
   mandatory hard points and preserve unresolved conflicts; code describes
   current behavior but does not automatically establish intended behavior.
7. Propose enrichment of concepts, techniques, use cases and personas in
   their existing files, including citations and confirmed corrections. Use
   [raci-delegator](.aikido/hard_points/agents/agent-aikido-raci-delegator.md) when applicable,
   or document the manual classification, to recommend responsible roles
   and paths. Preview assignments, changes, balancing, index and
   `AGENTS.md` updates; obtain approval before creating, moving or editing
   files. Do not replace unrelated content or change hard-point RACI
   specifications without separate authorization.
8. Apply approved changes; preserve reciprocal links and project context.
   Balance only where needed under the applicable mode and category limits,
   then update affected indexes and interface references. List missing or
   obsolete documentation and other gaps with cited evidence. Offer
   [bank-populate](.aikido/hard_points/agents/agent-aikido-bank-populate.md) only after the
   final gap report and explicit approval.
9. Validate changed files and affected links with
   [validator](.aikido/hard_points/agents/agent-aikido-validator.md) when available and
   permitted; request approval for fixes outside the approved scope. Report
   sources and actual coverage, files changed, unresolved conflicts, gaps,
   checks, errors and next actions. Do not claim full synchronization or
   compliance if analysis or validation was incomplete.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

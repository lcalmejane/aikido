---
description: Initialize a team RACI and role-based Memory Bank organization in STANDARD or LIGHT mode. Do NOT use for document classification or ordinary content creation.
hosts: all
---

# /init-raci-aikido

## Fiche

Gather or analyze team roles, activities and knowledge domains; propose a RACI
and mode-appropriate structure; create only the approved specification and
navigation changes. Preserve existing project content. Treat RACI assignments
as proposals until the user validates them.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Procedure

1. Detect STANDARD or LIGHT from `.aikido/index.md` and the applicable
   [hard points](.aikido/hard_points/ai-kido.md). If the mode is unclear, ask the user.
   Ask for a team name using alphanumeric characters and hyphens; reject an
   unsafe or invalid name and ask again.
2. Ask the user to select existing team documents, the existing `gen/`
   structure, manual entry, or a combination. List selected documents and
   obtain confirmation before analyzing them. Use
   [explore-bank](.aikido/hard_points/agents/agent-aikido-explore-bank.md) when available, or
   report a scoped manual fallback. Extract roles, responsibilities,
   expertise, workflows, technology and domains with source references and
   confidence; display the synthesis and request corrections.
3. Collect or correct roles, the organization's production workflow and its
   concepts, techniques, use cases and optional business domains. Offer the
   standard sequence of analysis, design, development, validation, deployment
   and maintenance as an editable starting point.
   - STANDARD: at least two roles; recommend 4–7 and warn above seven.
   - LIGHT: choose a single actor without a RACI, or a minimal matrix of
     2–3 polyvalent roles using unified files and no role subdirectories.
4. For a matrix, propose roles as columns and activities as rows, with
   R=Responsible, A=Accountable, C=Consulted and I=Informed. Require at least
   one R for each activity. Show the matrix and obtain user approval.
5. In STANDARD, use [raci-delegator](.aikido/hard_points/agents/agent-aikido-raci-delegator.md)
   when available, or documented manual classification, to propose safe
   role slugs and domain-to-role paths under `gen/concepts/`, `gen/techniques/`
   and `gen/use_cases/`. Check applicable depth and branching rules; show the
   resulting structure and obtain approval. Do not invent missing roles or
   create directories outside the approved structure.
6. Preview the changes, including existing-file modifications, and request
   explicit permission before creating or replacing a hard point. Preserve
   existing content and do not overwrite a conflicting specification.
   - STANDARD: create `.aikido/hard_points/aikido-raci-<team>.md`.
   - LIGHT minimal: create `.aikido/hard_points/aikido-raci-light-<team>.md`.
   - LIGHT single actor: create no RACI file.

   Include team context, roles and responsibilities, approved matrix,
   knowledge domains, organization, collaboration and review workflow,
   version, date and status. Update `.aikido/hard_points/index.md` where a
   RACI file exists, `.aikido/index.md` and `AGENTS.md` with the appropriate
   organization and links. If `AGENTS.md` is damaged, preserve a backup
   before an authorized update. Do not replace unrelated content.
7. Validate changed files with [validator](.aikido/hard_points/agents/agent-aikido-validator.md)
   if available and permitted, or report a manual fallback. Check applicable
   line limits, metadata, role distribution, at least one R per activity,
   structural limits and reciprocal links. Report measured results, missing
   evidence and issues with paths and proposed fixes; never claim compliance
   based on a guessed score. Summarize mode, roles, paths and outstanding work.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

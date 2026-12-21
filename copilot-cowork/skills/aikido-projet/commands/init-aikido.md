---
description: Initialize or enrich a project's AI-KIDO Memory Bank in STANDARD or LIGHT mode. Do NOT use for upgrades, a full project audit or persona creation.
hosts: all
---

# /init-aikido

## Fiche

Initialize fundamental concepts, techniques, use cases and navigation from
approved project evidence. Preserve existing content; do not create personas.
Execute with available host tools, without generating shell scripts. Preview
and obtain approval before modifying or replacing existing files.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Procedure

1. Inspect `.aikido/index.md`. A missing index or `AIKIDO_MODE: UNSET` is not
   initialized: ask the user to select STANDARD or LIGHT. Otherwise detect the
   mode from its hard-point reference and continue in that mode; a mode change
   requires a separate explicit migration. If mode detection is ambiguous,
   ask rather than guessing.
2. Ask whether to analyze selected hard points, project sources, both, or
   use manual input. If hard-point paths are unspecified in that mode, inspect
   the applicable hard points. Apply
   [scope-first](.aikido/hard_points/system/search/scope-first.md) and the
   [Kimono capability gate](.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate)
   before discovery; pass only verified callable names to the packaged
   bootstrap/check runtime, preview before approval and refresh its local
   feature flag only during an approved installation. Report missing or
   inaccessible sources and offer manual collection.
3. Extract project name, domain, objective, constraints, users, system,
   functional components, stack, terminology and existing patterns with
   cited sources. Use [explore-bank](.aikido/hard_points/agents/agent-aikido-explore-bank.md)
   for relevant Memory Bank context and permitted code search for project
   sources, or report a scoped direct fallback. Show the synthesis and ask
   for corrections; request missing context, architecture and stack manually.
   Start from the *Project topology* of `tools.md` rather than listing folders.
   When the project has code, also record its **settings and default values**
   (options, defaults, limits, constants, exit codes) with their file, in one
   `techniques/` page: one line per setting, and when a setting has several
   values depending on where it is used, list them all with their context.
   Head it with `> **Checked at commit**: \`<git rev-parse HEAD>\`` so that
   its lines can be found stale ([task preparation](.aikido/hard_points/concepts/task-preparation.md)).
4. Inspect existing `gen/concepts/`, `techniques/` and `use_cases/` before
   generation. Enrich existing files rather than duplicating or replacing
   them. Use [truth-evaluator](.aikido/hard_points/agents/agent-aikido-truth-evaluator.md)
   for conflicts when available; present unresolved conflicts for the user
   to decide. Propose 3–5 fundamental use cases in STANDARD or at most three
   critical use cases in LIGHT, grounded in the approved context.
5. In STANDARD, propose roles, RACI responsibilities and role-based paths;
   use [raci-delegator](.aikido/hard_points/agents/agent-aikido-raci-delegator.md) when
   available. In LIGHT, ask whether to use one actor without a matrix or a
   minimal RACI of 2–3 roles and unified files. Do not invent team roles.
6. Preview the exact files and changes, including backups for conflicts,
   indexes and `AGENTS.md`; request approval before writing. Generate or
   enrich, as applicable:
   - STANDARD: project glossary when supported by sources, system
     architecture and C1 context, tech stack, fundamental use cases and
     RACI matrix under the approved `gen/` role paths.
   - LIGHT: `gen/concepts/core-concepts.md`,
     `gen/techniques/core-techniques.md`,
     `gen/use_cases/use-cases-critiques.md`, and an optional
     `gen/concepts/matrice-raci-light.md`.

   Write every folder and file as its full path from the project root, as
   listed on disk: never shorten a list of folders to their last names.
   Include appropriate version/date/status metadata, cited evidence and
   diagrams only where supported; use text when a diagram cannot be made.
   Create only approved role directories. Preserve all unrelated content and
   any bootstrap-managed `aikido:begin` / `aikido:end` block in `AGENTS.md`.
   Update the mode reference, project context and applicable sectoral and
   main indexes, with reciprocal links. Never list uncreated personas as if
   they existed.
7. Validate changed files with [validator](.aikido/hard_points/agents/agent-aikido-validator.md)
   when available and permitted, or report a manual fallback. Check
   category-specific limits, metadata, placement, nonempty content and
   reciprocal links. Check that every folder and file cited in the written
   files exists, and correct those that do not: a wrong path misleads every
   later search. Report created/updated paths, selected mode, missing
   evidence, unresolved conflicts and actual validation; do not claim
   completion if required operations or checks failed.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

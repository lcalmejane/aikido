---
name: create-search-plan
description: "Create a technology-specific code search plan interactively. Do NOT use to validate an existing plan or start private task tracking."
globs: .aikido/hard_points/system/search/plans/README.md, .aikido/hard_points/agents/agent-aikido-explore-code.md
hosts: all
---

# /create-search-plan

Apply the [search skill](.aikido/hard_points/system/search/SKILL.md).

## Fiche

- **Role**: create shared Git knowledge for `agent-aikido-explore-code`.
- **Input**: technology, specificity, search method, extensions and exclusions.
- **Output**: a plan under `system/search/plans/`, validation result and checklist.
- **Boundaries**: do not overwrite without explicit approval; do not convert or
  move plans into private tasks. Offer `/aikido-import-plan` separately, with
  user approval. For existing plans use `/validate-search-plan`.

## Workflow

1. Read `.aikido/hard_points/system/search/plans/README.md` and
   `.aikido/hard_points/agents/agent-aikido-explore-code.md` using host file
   actions. The README template and agent requirements are authoritative; stop
   if either prerequisite is missing.
2. Ask for technology and generic, version-specific or framework-specific
   level; ask for the version or framework if applicable. Ask for `naive`
   (recommended/default), `semantic` or `ast-based` method, extensions and
   additional exclusions. Always exclude `node_modules`, `vendor`, `dist`,
   `build` and `.git`. Suggest extensions: Python `.py .pyw .pyx`; Java
   `.java .class .jar`; Go `.go`; Rust `.rs`; Ruby `.rb .rake .gemspec`;
   C# `.cs .csx`; Kotlin `.kt .kts`; Swift `.swift`. Suggest extra exclusions
   Python `__pycache__ *.egg-info .venv venv`, Java `target out`, Rust
   `target`, Ruby `.bundle`; otherwise ask without extra defaults.
3. Resolve the destination under `.aikido/hard_points/system/search/plans/`:
   `{technology}/plan.md`, `{technology}/{version}/plan.md` or
   `{technology}/{framework}/plan.md`. Prepare content using the README and
   [generation reference](references/create-search-plan-template.md).
4. Preview technology, specificity, destination, extensions, additional
   exclusions and method; request confirmation before creating directories or
   writing. If the destination exists, never overwrite without explicit
   approval. Use host file actions and report the resulting path.
5. Automatically run `/validate-search-plan` with host file actions and report
   its actual result, or explicitly say it could not run. Show a checklist:
   plan, metadata and mandatory sections created; patterns, import resolution,
   output examples and real-project tests remain to customize or complete;
   validation passed only if the report says so.
6. Recommend refining regexes, completing import resolution, enriching examples,
   validation and functional tests. Ask whether to open the plan; use an
   exposed editor action if available, otherwise return the path.

Expert requests may supply `--tech=python --level=generic --method=naive`;
`--clone=php/plan.md --tech=hack` requests adaptation of an existing plan.
Resolve missing choices, preview and confirm before writing in either mode.
If host file actions or Node.js are unavailable, stop and report it.
Standard patterns make a starting point, not proof of correctness.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

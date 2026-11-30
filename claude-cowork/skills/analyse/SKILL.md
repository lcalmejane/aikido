---
name: analyse
description: "Use when summarising or extracting entities, facts and structure from a supplied text, code or data excerpt into the JSON the skill defines. Do NOT use for whole-project analysis (/analyse-project), Memory Bank audits (/analyse-aikido) or private Task Store files."
---

## Cowork execution boundary

Before following the canonical instructions, verify that the plugin root `${CLAUDE_PLUGIN_ROOT}` resolves to a readable installed package. Resolve relative references from the canonical source file, not this generated wrapper. Use only tools actually exposed in this Cowork session; Claude Code tool names do not prove that those tools are available here.

Before any project write, confirm the user-selected persistent project folder and its access permissions. Do not assume `${CLAUDE_PROJECT_DIR}`, a host filesystem path, or a temporary session directory is the intended project. Bootstrap, migration, update and removal additionally require an available command tool and Node.js. Use the packaged runtime with explicit `--root` and `--package` paths where applicable; review its plan and obtain confirmation of the exact plan ID before applying it. Do not replace the runtime with manual copies.

For `/aikido:init-aikido` without an installed lock, first choose STANDARD, LIGHT or UNSET with the user and run `node "<plugin-root>/scripts/bootstrap-plan.mjs" --root "<project-root>" --package "<plugin-root>" --mode <mode>`. Apply only after confirmation using `--apply --confirm <plan-id>`, then follow the canonical initialization command.

If a required path, tool, runtime or permission is unavailable, stop before writing and report `AIKIDO_COWORK_UNAVAILABLE` with the missing prerequisite. Do not install dependencies, change permissions or claim success to bypass the restriction. Never write into the plugin cache. These are prompt instructions, not a host-enforced sandbox.

When the project has `.aikido/lock.json`, prefer its installed `.aikido/hard_points/` source. Otherwise read the bundled source at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/analyse/SKILL.md`. Never write into the plugin cache.


# Analyse – AI-KIDO Internal Skill

## Description
This Skill provides analysis capabilities for text, code, and structured data.
It lets the agent interpret, summarize, and extract relevant information from various documents.

## Metadata
- **Name**: analyse
- **Version**: 1.6.0
- **Author**: AI-KIDO Team
- **Category**: analysis / comprehension
- **Metadata tokens**: ~100 (loaded on each invocation)

## Instructions (level 2)
1. Receive the text or file to analyse.
   Never read or return private Task Store cards, prompts, journals, or
   projections from `.private/`, `.task-store/`, `aikido/tasks/`, or any
   directory containing a Task Store `store.json`. These are user-private data,
   not Memory Bank or project sources.
2. Determine the content type (plain-text, code, JSON, etc.).
3. Apply extraction algorithms:
   - Concise summary (max 3 sentences).
   - Key entity extraction.
   - Detection of important sections.
4. Read-only: nothing to preview or confirm. If the content or a required reader is unavailable, stop and report it.
5. Return a JSON object containing:
   ```json
   {
     "summary": "...",
     "entities": ["..."],
     "highlights": ["..."]
   }
   ```

## Resources (level 3)
- In a generated skill package, `_shared/plan-validation/validate.mjs`
  validates analysis plans using the project root as its working directory.
  In a project checkout, use `.aikido/hard_points/system/plan-validation/validate.mjs`.
- Python libraries: `nltk`, `spacy`, `tree-sitter` (for code).

## Usage
The agent invokes this Skill when a query requires deep understanding of the provided content.
The Skill first loads metadata, then instructions, and finally additional resources only if needed (progressive disclosure).

## Notes
- The Skill is **stateless**: each call is independent.
- Size limit: up to 10k input tokens. Beyond that, run `node split.mjs <file> [--max-tokens N]` (in this skill directory): it returns line ranges cut at headings, then blank lines, never the content. Analyse each range in turn and merge the results; if Node is unavailable, stop and report it.
- Results are returned in UTF-8 without additional formatting.

## Associated Aikido Agents
- `agent-aikido-update-controller` – manages the update process and uses the analyse Skill.
- `agent-aikido-bank-populate` – uses the analyse Skill to extract and analyse project content.
- `agent-aikido-explore-all` – combines search and analysis, including the analyse Skill.
- `agent-aikido-explore-code` – explores source code and applies the analyse Skill.
- `agent-aikido-explore-bank` – explores the Memory Bank and uses the analyse Skill.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).

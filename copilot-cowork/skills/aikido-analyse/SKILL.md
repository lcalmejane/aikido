---
name: aikido-analyse
description: "Use when summarising or extracting entities, facts and structure from a supplied text, code or data excerpt into the JSON the skill defines. Do NOT use for whole-project analysis (/analyse-project), Memory Bank audits (/analyse-aikido) or private Task Store files."
license: MIT (c) 2025-2026 DEDALE-SOFTWARE SAS, see LICENSE.txt
metadata:
  category: analysis
  icon: Brain
  plugin: aikido
  source: "AI-KIDO 1.6.5 system skill analyse; commands create-analyse-plan, validate-analyse-plan"
---

# Analyse – AI-KIDO Internal Skill

## Description
This Skill provides analysis capabilities for text, code, and structured data.
It lets the agent interpret, summarize, and extract relevant information from various documents.

## Metadata
- **Name**: analyse
- **Version**: 1.6.5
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

## AI-KIDO commands served by this Skill

The user asks in plain words; no slash command is typed.

| Command | Purpose |
|---|---|
| [create-analyse-plan](commands/create-analyse-plan.md) | Create a project analysis plan interactively for /analyse-project. Do NOT use to validate a plan or create private task tracking. |
| [validate-analyse-plan](commands/validate-analyse-plan.md) | Validate an analysis plan's structure and report limitations. Do NOT use to create plans or private task tracking. |

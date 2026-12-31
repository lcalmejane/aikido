---
name: aikido-projet
description: "Run the AI-KIDO project and Memory Bank commands: init-aikido, init-glossaire, init-raci-aikido, learn, check-truth, analyse-project, analyse-aikido, show-plan and aikido-plan-task. Use when the user says \"init aikido\", \"initialise le glossaire\", \"init RACI\", \"retiens ça\" or \"learn\", \"vérifie la vérité de la Memory Bank\", \"analyse le projet\", \"montre le plan\" or \"planifie la tâche\". Do NOT use for method updates (use aikido-maj), one search (use aikido-search) or task cards (use aikido-tasks)."
license: MIT (c) 2025-2026 DEDALE-SOFTWARE SAS, see LICENSE.txt
metadata:
  category: productivity
  icon: BookOpen
  plugin: aikido
  source: "AI-KIDO 1.6.5 commands init-aikido, init-glossaire, init-raci-aikido, learn, check-truth, analyse-project, analyse-aikido, show-plan, aikido-plan-task"
---

# aikido-projet

Serves the AI-KIDO commands listed below. Read the command file and follow it; resolve its links from the project's installed `.aikido/hard_points/commands/` folder unless the linked file is bundled here.

## AI-KIDO commands served by this Skill

The user asks in plain words; no slash command is typed.

| Command | Purpose |
|---|---|
| [init-aikido](commands/init-aikido.md) | Initialize or enrich a project's AI-KIDO Memory Bank in STANDARD or LIGHT mode. Do NOT use for upgrades, a full project audit or persona creation. |
| [init-glossaire](commands/init-glossaire.md) | Create or update a domain-organized project business glossary from cited sources. Do NOT use for a general AI-KIDO glossary or RACI initialization. |
| [init-raci-aikido](commands/init-raci-aikido.md) | Initialize a team RACI and role-based Memory Bank organization in STANDARD or LIGHT mode. Do NOT use for document classification or ordinary content creation. |
| [learn](commands/learn.md) | Learn scoped, evidence-based behavioral rules from the current context with explicit user approval. Do NOT use for code/documentation drift audits, project analysis or agent creation. |
| [check-truth](commands/check-truth.md) | Check scoped Memory Bank documentation against its sources, report drift and optionally remediate approved findings. Do NOT use for a general AI-KIDO compliance audit or an update migration. |
| [analyse-project](commands/analyse-project.md) | Analyze selected project code, documentation and configuration to enrich AI-KIDO Truth Tables. Do NOT use for a Memory Bank compliance audit or documentation-only truth check. |
| [analyse-aikido](commands/analyse-aikido.md) | Audit an AI-KIDO Memory Bank for structural, navigational, RACI and consistency issues and propose corrections. Do NOT use for source-code truth checks or project analysis. |
| [show-plan](commands/show-plan.md) | List or inspect private AI-KIDO task plans and their pinned workflows. Do NOT use to create a plan or list task cards. |
| [aikido-plan-task](commands/aikido-plan-task.md) | Create and instantiate a private task plan against a versioned workflow. Do NOT use for launching, scheduling or importing an existing analysis or search plan. |

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).

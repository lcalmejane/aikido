---
name: aikido-createur
description: "Create AI-KIDO building blocks: personas and agent-aikido-* technical agents, commands, skills, agents compiled from a use, and the list of AI-KIDO commands with the aikido-* skill serving each. Use when the user asks to \"create an AI-KIDO persona\", \"create an AI-KIDO command\", \"create a skill\", \"compile an agent from this use case\" or \"list the AI-KIDO commands\". Do NOT use for editing workflow definitions (use aikido-workflow) or optimizing commands (use aikido-optimize)."
license: MIT (c) 2025-2026 DEDALE-SOFTWARE SAS, see LICENSE.txt
metadata:
  category: productivity
  icon: Wrench
  plugin: aikido
  source: "AI-KIDO 1.6.5 commands create-persona, create-command, create-skill, compile-agent-from-use, list-command"
---

# aikido-createur

Serves the AI-KIDO commands listed below. Read the command file and follow it; resolve its links from the project's installed `.aikido/hard_points/commands/` folder unless the linked file is bundled here.

## AI-KIDO commands served by this Skill

The user asks in plain words; no slash command is typed.

| Command | Purpose |
|---|---|
| [create-persona](commands/create-persona.md) | Create an AI-KIDO expert persona or technical agent interactively. Do NOT use to compile an agent from an existing use case. |
| [create-command](commands/create-command.md) | Create an AI-KIDO command interactively, with duplicate detection and relevant Memory Bank references. Do NOT use to optimize an existing command or create a persona. |
| [create-skill](commands/create-skill.md) | Create an AI-KIDO skill skeleton interactively, optionally packaging an existing command. Do NOT use to install an external skill or create an agent. |
| [compile-agent-from-use](commands/compile-agent-from-use.md) | Compile a versioned specialized agent from an existing agent, command, use case or manual configuration. Do NOT use to optimize an existing command or create a standalone persona. |
| [list-command](commands/list-command.md) | List AI-KIDO commands and descriptions from the project's command catalog. Do NOT use to create, modify or execute commands. |

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).

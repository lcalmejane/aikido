---
name: create-persona
description: "Create an AI-KIDO expert persona or technical agent interactively. Do NOT use to compile an agent from an existing use case."
---

# /aikido-method:create-persona

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/create-persona.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/create-persona.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
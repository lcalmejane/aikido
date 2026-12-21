---
name: create-command
description: "Create an AI-KIDO command interactively, with duplicate detection and relevant Memory Bank references. Do NOT use to optimize an existing command or create a persona."
---

# /aikido-method:create-command

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/create-command.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/create-command.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
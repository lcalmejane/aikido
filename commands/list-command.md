---
name: list-command
description: "List AI-KIDO commands and descriptions from the project's command catalog. Do NOT use to create, modify or execute commands."
---

# /aikido-method:list-command

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/list-command.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/list-command.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
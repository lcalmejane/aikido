---
name: create-skill
description: "Create an AI-KIDO skill skeleton interactively, optionally packaging an existing command. Do NOT use to install an external skill or create an agent."
---

# /aikido-method:create-skill

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/create-skill.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/create-skill.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
---
name: skill-manage
description: "Search and manage installed skills through an explicitly approved human action. Do NOT use to create a skill or install an MCP server."
---

# /aikido-method:skill-manage

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/skill-manage.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/skill-manage.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
---
name: clean-index
description: "Remove orphaned entries from the V3.1 structure index or rebuild it. Do NOT use to delete project files or assert full index consistency."
---

# /aikido-method:clean-index

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/clean-index.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/clean-index.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
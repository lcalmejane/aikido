---
name: reindex-projet
description: "Rebuild the current project's complete structure index. Do NOT use for subtree-only indexing or to claim structural validation."
---

# /aikido-method:reindex-projet

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/reindex-projet.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/reindex-projet.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
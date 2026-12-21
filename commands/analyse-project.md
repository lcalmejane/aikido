---
name: analyse-project
description: "Analyze selected project code, documentation and configuration to enrich AI-KIDO Truth Tables. Do NOT use for a Memory Bank compliance audit or documentation-only truth check."
---

# /aikido-method:analyse-project

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/analyse-project.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/analyse-project.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
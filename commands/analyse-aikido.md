---
name: analyse-aikido
description: "Audit an AI-KIDO Memory Bank for structural, navigational, RACI and consistency issues and propose corrections. Do NOT use for source-code truth checks or project analysis."
---

# /aikido-method:analyse-aikido

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/analyse-aikido.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/analyse-aikido.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
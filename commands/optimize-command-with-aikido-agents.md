---
name: optimize-command-with-aikido-agents
description: "Analyze AI-KIDO commands and propose behavior-preserving agent, Kimono and RTK substitutions. Do NOT use for bulk replacements or to change a command's behavior."
---

# /aikido-method:optimize-command-with-aikido-agents

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/optimize-command-with-aikido-agents.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/optimize-command-with-aikido-agents.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
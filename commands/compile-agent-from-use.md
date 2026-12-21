---
name: compile-agent-from-use
description: "Compile a versioned specialized agent from an existing agent, command, use case or manual configuration. Do NOT use to optimize an existing command or create a standalone persona."
---

# /aikido-method:compile-agent-from-use

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/compile-agent-from-use.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/compile-agent-from-use.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
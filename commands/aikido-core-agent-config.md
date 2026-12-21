---
name: aikido-core-agent-config
description: "Show, save or clear the connection used to reach a remote Tatami Core Agent. Do NOT use for launching tasks or storing tokens in files; tokens stay in environment variables."
---

# /aikido-method:aikido-core-agent-config

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/aikido-core-agent-config.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/aikido-core-agent-config.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
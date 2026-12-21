---
name: check-claude
description: "Run the AI-KIDO distribution audit for Claude Code. Do NOT use for hosts other than Claude Code; use /check-cli."
---

# /aikido-method:check-claude

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/check-claude.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/check-claude.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
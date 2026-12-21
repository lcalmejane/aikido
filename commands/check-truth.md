---
name: check-truth
description: "Check scoped Memory Bank documentation against its sources, report drift and optionally remediate approved findings. Do NOT use for a general AI-KIDO compliance audit or an update migration."
---

# /aikido-method:check-truth

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/check-truth.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/check-truth.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
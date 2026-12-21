---
name: aikido-plan-task
description: "Create and instantiate a private task plan against a versioned workflow. Do NOT use for launching, scheduling or importing an existing analysis or search plan."
---

# /aikido-method:aikido-plan-task

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/aikido-plan-task.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/aikido-plan-task.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
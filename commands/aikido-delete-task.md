---
name: aikido-delete-task
description: "Permanently delete a finished, cancelled or archived private task. Do NOT use for running or waiting tasks (stop them first) or editing card files."
---

# /aikido-method:aikido-delete-task

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/aikido-delete-task.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/aikido-delete-task.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
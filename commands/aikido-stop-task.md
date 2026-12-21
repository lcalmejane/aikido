---
name: aikido-stop-task
description: "Stop a running private task, on the Core Agent when it runs there. Do NOT use for deleting a task or undoing work already done."
---

# /aikido-method:aikido-stop-task

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/aikido-stop-task.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/aikido-stop-task.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
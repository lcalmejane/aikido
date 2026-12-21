---
name: aikido-resume-task
description: "Resume a waiting task with a revision-checked state change. Do NOT use for starting a new task, retrying unknown effects blindly or bypassing a rejection acknowledgement."
---

# /aikido-method:aikido-resume-task

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/aikido-resume-task.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/aikido-resume-task.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
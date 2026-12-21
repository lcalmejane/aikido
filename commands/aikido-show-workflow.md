---
name: aikido-show-workflow
description: "List or inspect immutable AI-KIDO workflow snapshots. Do NOT use for editing or publishing a workflow; use /workflow-edit or /workflow-publish."
---

# /aikido-method:aikido-show-workflow

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/aikido-show-workflow.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/aikido-show-workflow.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
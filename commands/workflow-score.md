---
name: workflow-score
description: "Report the automated share of a workflow/2: states, hooks and card. Do NOT use for cost estimates or behavioural tests; use /workflow-test."
---

# /aikido-method:workflow-score

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/workflow-score.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/workflow-score.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
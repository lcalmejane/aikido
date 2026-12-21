---
name: validate-analyse-plan
description: "Validate an analysis plan's structure and report limitations. Do NOT use to create plans or private task tracking."
---

# /aikido-method:validate-analyse-plan

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/validate-analyse-plan.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/validate-analyse-plan.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
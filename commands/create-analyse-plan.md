---
name: create-analyse-plan
description: "Create a project analysis plan interactively for /analyse-project. Do NOT use to validate a plan or create private task tracking."
---

# /aikido-method:create-analyse-plan

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/create-analyse-plan.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/create-analyse-plan.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
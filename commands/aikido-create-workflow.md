---
name: aikido-create-workflow
description: "Create and register an immutable declarative AI-KIDO workflow version. Do NOT use for workflow/2 drafts edited by hand; use /workflow-new."
---

# /aikido-method:aikido-create-workflow

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/aikido-create-workflow.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/aikido-create-workflow.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
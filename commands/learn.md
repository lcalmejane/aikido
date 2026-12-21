---
name: learn
description: "Learn scoped, evidence-based behavioral rules from the current context with explicit user approval. Do NOT use for code/documentation drift audits, project analysis or agent creation."
---

# /aikido-method:learn

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/learn.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/learn.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
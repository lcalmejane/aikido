---
name: aikido-review
description: "Review a change against evidence, reporting only reproducible findings without editing code. Do NOT use for fixing the code or style-only remarks; report reproducible defects only."
---

# /aikido-method:aikido-review

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/aikido-review.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/aikido-review.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
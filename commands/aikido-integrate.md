---
name: aikido-integrate
description: "Integrate task branches into the project, cleanly and in the right order, resolving conflicts through explicit choices. Do NOT use for pushing or for branches that are not task branches."
---

# /aikido-method:aikido-integrate

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/aikido-integrate.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/aikido-integrate.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
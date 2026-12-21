---
name: init-glossaire
description: "Create or update a domain-organized project business glossary from cited sources. Do NOT use for a general AI-KIDO glossary or RACI initialization."
---

# /aikido-method:init-glossaire

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/init-glossaire.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/init-glossaire.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
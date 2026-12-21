---
name: download-site
description: "Downloads a website and converts its content to Markdown Do NOT use for searching the Web or downloading outside the requested prefix."
---

# /aikido-method:download-site

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/system/web/commands/download-site.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/web/commands/download-site.md`. Never write into the plugin cache.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.
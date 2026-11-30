---
name: list-command
description: "List AI-KIDO commands and descriptions from the project's command catalog. Do NOT use to create, modify or execute commands."
disable-model-invocation: true
---

# /list-command

Read and execute `.aikido/hard_points/commands/list-command.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

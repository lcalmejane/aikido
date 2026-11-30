---
name: create-command
description: "Create an AI-KIDO command interactively, with duplicate detection and relevant Memory Bank references. Do NOT use to optimize an existing command or create a persona."
disable-model-invocation: true
---

# /create-command

Read and execute `.aikido/hard_points/commands/create-command.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

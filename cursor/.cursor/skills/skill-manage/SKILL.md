---
name: skill-manage
description: "Search and manage installed skills through an explicitly approved human action. Do NOT use to create a skill or install an MCP server."
disable-model-invocation: true
---

# /skill-manage

Read and execute `.aikido/hard_points/commands/skill-manage.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

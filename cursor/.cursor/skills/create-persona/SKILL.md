---
name: create-persona
description: "Create an AI-KIDO expert persona or technical agent interactively. Do NOT use to compile an agent from an existing use case."
disable-model-invocation: true
---

# /create-persona

Read and execute `.aikido/hard_points/commands/create-persona.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

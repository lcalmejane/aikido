---
name: analyse-aikido
description: "Audit an AI-KIDO Memory Bank for structural, navigational, RACI and consistency issues and propose corrections. Do NOT use for source-code truth checks or project analysis."
disable-model-invocation: true
---

# /analyse-aikido

Read and execute `.aikido/hard_points/commands/analyse-aikido.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

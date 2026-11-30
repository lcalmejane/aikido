---
name: init-aikido
description: "Initialize or enrich a project's AI-KIDO Memory Bank in STANDARD or LIGHT mode. Do NOT use for upgrades, a full project audit or persona creation."
disable-model-invocation: true
---

# /init-aikido

Read and execute `.aikido/hard_points/commands/init-aikido.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

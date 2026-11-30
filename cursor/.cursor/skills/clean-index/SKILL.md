---
name: clean-index
description: "Remove orphaned entries from the V3.1 structure index or rebuild it. Do NOT use to delete project files or assert full index consistency."
disable-model-invocation: true
---

# /clean-index

Read and execute `.aikido/hard_points/commands/clean-index.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

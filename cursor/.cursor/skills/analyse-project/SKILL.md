---
name: analyse-project
description: "Analyze selected project code, documentation and configuration to enrich AI-KIDO Truth Tables. Do NOT use for a Memory Bank compliance audit or documentation-only truth check."
disable-model-invocation: true
---

# /analyse-project

Read and execute `.aikido/hard_points/commands/analyse-project.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

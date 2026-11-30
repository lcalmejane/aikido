---
name: aikido-import-plan
description: "Import an existing AI-KIDO analysis or code-search plan into the private Task Store without changing its source. Do NOT use for free-form notes or creating a new plan from scratch."
disable-model-invocation: true
---

# /aikido-import-plan

Read and execute `.aikido/hard_points/commands/aikido-import-plan.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

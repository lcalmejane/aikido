---
name: show-plan
description: "List or inspect private AI-KIDO task plans and their pinned workflows. Do NOT use to create a plan or list task cards."
disable-model-invocation: true
---

# /show-plan

Read and execute `.aikido/hard_points/commands/show-plan.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

---
name: aikido-show-tasks
description: "List or inspect private task cards without mutating their state. Do NOT use for changing a card state; use the task commands that mutate."
disable-model-invocation: true
---

# /aikido-show-tasks

Read and execute `.aikido/hard_points/commands/aikido-show-tasks.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

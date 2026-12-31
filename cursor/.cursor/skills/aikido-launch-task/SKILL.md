---
name: aikido-launch-task
description: "Launch an explicitly requested private task with the agents of the current CLI, or on the Core Agent when present. Do NOT use for creating a plan, scheduling for later or resuming a waiting task."
disable-model-invocation: true
---

# /aikido-launch-task

Read and execute `.aikido/hard_points/commands/aikido-launch-task.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

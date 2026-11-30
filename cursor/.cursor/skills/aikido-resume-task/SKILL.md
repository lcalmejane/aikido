---
name: aikido-resume-task
description: "Resume a waiting task with a revision-checked state change. Do NOT use for starting a new task, retrying unknown effects blindly or bypassing a rejection acknowledgement."
disable-model-invocation: true
---

# /aikido-resume-task

Read and execute `.aikido/hard_points/commands/aikido-resume-task.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

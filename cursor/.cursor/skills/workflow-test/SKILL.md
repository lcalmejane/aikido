---
name: workflow-test
description: "Simulate a workflow/2 with stub agents and report coverage, branches and loop bounds. Do NOT use for publishing or scoring the automated share."
disable-model-invocation: true
---

# /workflow-test

Read and execute `.aikido/hard_points/commands/workflow-test.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

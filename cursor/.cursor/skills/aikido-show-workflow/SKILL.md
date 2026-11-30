---
name: aikido-show-workflow
description: "List or inspect immutable AI-KIDO workflow snapshots. Do NOT use for editing or publishing a workflow; use /workflow-edit or /workflow-publish."
disable-model-invocation: true
---

# /aikido-show-workflow

Read and execute `.aikido/hard_points/commands/aikido-show-workflow.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

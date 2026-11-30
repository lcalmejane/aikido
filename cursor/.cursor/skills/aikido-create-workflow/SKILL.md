---
name: aikido-create-workflow
description: "Create and register an immutable declarative AI-KIDO workflow version. Do NOT use for workflow/2 drafts edited by hand; use /workflow-new."
disable-model-invocation: true
---

# /aikido-create-workflow

Read and execute `.aikido/hard_points/commands/aikido-create-workflow.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

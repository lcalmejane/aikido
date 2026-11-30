---
name: workflow-publish
description: "Publish a tested workflow/2 version to the project's Core Agent, after confirmation. Do NOT use for untested drafts or replacing an already published version."
disable-model-invocation: true
---

# /workflow-publish

Read and execute `.aikido/hard_points/commands/workflow-publish.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

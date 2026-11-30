---
name: aikido-deps-check
description: "Report outdated or nonexistent dependency versions in any project. Do NOT use for editing manifests or installing updates; the check only reports."
disable-model-invocation: true
---

# /aikido-deps-check

Read and execute `.aikido/hard_points/commands/aikido-deps-check.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

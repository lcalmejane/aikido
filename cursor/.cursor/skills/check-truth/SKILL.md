---
name: check-truth
description: "Check scoped Memory Bank documentation against its sources, report drift and optionally remediate approved findings. Do NOT use for a general AI-KIDO compliance audit or an update migration."
disable-model-invocation: true
---

# /check-truth

Read and execute `.aikido/hard_points/commands/check-truth.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

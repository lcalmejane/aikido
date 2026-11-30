---
name: aikido-review
description: "Review a change against evidence, reporting only reproducible findings without editing code. Do NOT use for fixing the code or style-only remarks; report reproducible defects only."
disable-model-invocation: true
---

# /aikido-review

Read and execute `.aikido/hard_points/commands/aikido-review.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

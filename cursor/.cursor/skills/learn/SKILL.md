---
name: learn
description: "Learn scoped, evidence-based behavioral rules from the current context with explicit user approval. Do NOT use for code/documentation drift audits, project analysis or agent creation."
disable-model-invocation: true
---

# /learn

Read and execute `.aikido/hard_points/commands/learn.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

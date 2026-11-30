---
name: compile-agent-from-use
description: "Compile a versioned specialized agent from an existing agent, command, use case or manual configuration. Do NOT use to optimize an existing command or create a standalone persona."
disable-model-invocation: true
---

# /compile-agent-from-use

Read and execute `.aikido/hard_points/commands/compile-agent-from-use.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

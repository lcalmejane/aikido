---
name: optimize-command-with-aikido-agents
description: "Analyze AI-KIDO commands and propose behavior-preserving agent, Kimono and RTK substitutions. Do NOT use for bulk replacements or to change a command's behavior."
disable-model-invocation: true
---

# /optimize-command-with-aikido-agents

Read and execute `.aikido/hard_points/commands/optimize-command-with-aikido-agents.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

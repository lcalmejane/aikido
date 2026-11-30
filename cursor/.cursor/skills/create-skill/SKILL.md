---
name: create-skill
description: "Create an AI-KIDO skill skeleton interactively, optionally packaging an existing command. Do NOT use to install an external skill or create an agent."
disable-model-invocation: true
---

# /create-skill

Read and execute `.aikido/hard_points/commands/create-skill.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

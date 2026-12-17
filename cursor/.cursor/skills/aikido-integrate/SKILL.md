---
name: aikido-integrate
description: "Integrate task branches into the project, cleanly and in the right order, resolving conflicts through explicit choices. Do NOT use for pushing or for branches that are not task branches."
disable-model-invocation: true
---

# /aikido-integrate

Read and execute `.aikido/hard_points/commands/aikido-integrate.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

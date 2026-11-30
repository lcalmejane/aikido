---
name: init-glossaire
description: "Create or update a domain-organized project business glossary from cited sources. Do NOT use for a general AI-KIDO glossary or RACI initialization."
disable-model-invocation: true
---

# /init-glossaire

Read and execute `.aikido/hard_points/commands/init-glossaire.md` from the initialized project's AI-KIDO Memory Bank.

Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

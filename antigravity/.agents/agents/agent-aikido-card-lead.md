---
name: agent-aikido-card-lead
description: "Lead one Task Store card, or one part of a delegated change, from design to proof, with few tools and a short brief. Do NOT use for search-only work, or when the part needs most of the conversation."
tools:
  - view_file
  - grep_search
  - replace_file_content
  - run_command
mainAgent: true
subagent: true
commandExecutionPolicy: sandbox
---

# agent-aikido-card-lead

Read `.aikido/hard_points/agents/agent-aikido-card-lead.md` from this project's AI-KIDO Memory Bank. Run the AI-KIDO bootstrap first if this project has no `.aikido/hard_points/` directory.

Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. Never assume parent MCP tools are inherited or widen tool permissions.

Read `.aikido/hard_points/system/orchestrator/swarm.md` when delegating or receiving a collaboration brief. Consider useful Swarm parallelism and peer/relay communication only with verified executor tools. Retain context for permitted same-task follow-ups; clean reuse requires a real verified host reset, otherwise use a fresh worker. Never widen this role's permissions.

Follow that file as your complete role definition, then perform the delegated task.

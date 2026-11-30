## AI-KIDO Memory Bank

This project uses AI-KIDO {{AIKIDO_VERSION}}, an AI Memory Bank construction method by meta-harness.

- **Entry point**: read [`.aikido/index.md`](.aikido/index.md) first and follow its links recursively,
  loading only what the request needs.
- **Priority**: `.aikido/hard_points/` (method, immutable) > `.aikido/gen/` (project Truth Tables)
  > `.aikido/spec/` (personal, ignored unless explicitly activated).
- **Internal agents** (`agent-aikido-*`) do not load `.aikido/index.md`; exchanges with them are strict JSON.
- **Orchestration**: [`agent-aikido-orchestrator`](.aikido/hard_points/agents/agent-aikido-orchestrator.md)
  collaborates with the host's native orchestrator when one exists.
- **Swarm and reuse**: all agents apply [`swarm.md`](.aikido/hard_points/system/orchestrator/swarm.md)
  at delegation: useful parallelism, verified peer/relay tools, same-task retention;
  clean reuse requires a real host reset, otherwise use fresh context.
- **Learned rules**: read [`.aikido/gen/learned.md`](.aikido/gen/learned.md) at the start of every request,
  together with the hard points (mandatory, even when it holds no rule yet). Maintained by `/learn`.
- **Catalog**: [agents](agents_list.md) | [commands](commands_list.md) | [skills](skills_list.md)
- **Search**: apply the [Kimono capability gate](.aikido/hard_points/system/search/SKILL.md).
  Prefer exposed Kimono retrieval tools; keep native search for verification or explicit fallback.

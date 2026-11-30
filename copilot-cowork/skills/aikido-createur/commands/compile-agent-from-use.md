---
description: Compile a versioned specialized agent from an existing agent, command, use case or manual configuration. Do NOT use to optimize an existing command or create a standalone persona.
hosts: all
---

# /compile-agent-from-use

## Fiche

Interactively assemble a specialized, traceable agent from approved
AI-KIDO sources. Ask for the compilation mode before scanning; inspect only
the selected scope. Preserve actual permissions and report incomplete
validation instead of claiming autonomous readiness.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Procedure

1. Without scanning, ask the user to choose: modify an existing compiled
   agent, compile from a command, compile from a use case, or configure
   manually. Then inspect only the relevant selection: `out/agents/index.md`,
   `.aikido/hard_points/commands/`, or `.aikido/gen/use_cases/`. For manual
   mode ask for name, specialization, personas and optional techniques.
   Inspect `.aikido/gen/personas/` only if the user requests its list or
   chooses automatic persona selection.
2. Show mode, base, specialization, chosen personas and techniques; ask for
   confirmation. On rejection return to configuration. Report missing
   inputs and suggest alternatives or separately creating a missing persona.
3. Use [explore-bank](.aikido/hard_points/agents/agent-aikido-explore-bank.md) when available,
   otherwise scoped host reads, to collect applicable hard points, selected
   personas, techniques, use cases and concepts with source citations. Auto
   selection must use available relevant personas, not assumed ones.
   Surface unresolved contradictions and request a decision.
4. Compile a concise system prompt and operational workflow, retaining the
   relevant constraints and meaning. Include specialization, sources,
   consultant personas, techniques, typical use cases and validation status.
   Remove duplication without claiming lossless compression or inventing
   metrics. Reference [Swarm and reuse](.aikido/hard_points/system/orchestrator/swarm.md)
   from the agent and its mapping, rebased to their output locations:
   consider useful parallelism and verified peer/relay tools, retain same-task
   context, and use fresh context unless a real host reset is verified.
   Respect native permissions and lifecycle; never invent tools.
5. Compare the candidate with existing `out/agents/` versions, classify the
   change and choose a strict semantic version and safe filename
   `agent-<usage>-vX.Y.Z.md`. Preview the agent, mapping, index and report
   changes, including any previous-version archival; obtain approval before
   writing. Never overwrite an existing version or archive silently.
6. Validate applicable hard points, line limit (500 lines for the compiled
   agent), declared persona coverage, technique consistency, output format,
   swarm links and instructions, and representative use cases when permitted.
   Use [validator](.aikido/hard_points/agents/agent-aikido-validator.md) when available and
   report unchecked or failed checks. Skills and tools produced by compilation
   must follow the [Node.js tooling standard](.aikido/hard_points/system/Skills.md#default-tooling-standard-nodejs):
   dependency-free Node.js 24+ `.mjs`, bounded JSON and `node --test`; report
   non-Node tooling as a gap rather than emitting new shell or Python tools.
7. Finalize only approved files: the agent, applicable mapping,
   `out/agents/index.md` and `out/agents/reports/<usage>-vX.Y.Z-report.md`.
   Preserve existing data and record real source/version traceability.
   Report paths, version, measured checks, conflicts and next steps; incomplete
   or failed validation is not a successful deployment.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

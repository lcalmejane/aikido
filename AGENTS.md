# AI Agents Configuration

> **Version**: 1.6.1 | **Date**: 2026-08-05 | **AI-KIDO Mode**: STANDARD

This file is the **standardized interface** exposing the AI-KIDO Memory Bank per LLM standard. It references personas, concepts, techniques and use cases via exclusive links (no content duplication).

## 📐 Internal Aikido Agents as Tools/Modes

Internal `agent-aikido-*` agents are simultaneously **tools**, **agents** and **modes**.
All return interactions between a mode and an internal Aikido agent **must be encoded as JSON**.
**Single JSON call per request** — aggregate multiple calls into one request with combined parameters.

**Orchestration**: [agent-aikido-orchestrator](.aikido/hard_points/agents/agent-aikido-orchestrator.md)
always works and adapts to the orchestrator already present: it **leads** when no
other general orchestrator exists (complete inventory), **collaborates** with an
existing native orchestrator (Claude Code, Kiro, Codex, Roo, or any registered
one: it follows its definition, guides it with a JSON plan, runs direct/MCP tasks
itself and takes over only what it verifiably cannot do, e.g. parallel tasks), or
**works directly** when the host is unknown. Native orchestration and host
instructions retain priority.
Use its [system skill](.aikido/hard_points/system/orchestrator/SKILL.md),
[JSON contract](.aikido/hard_points/system/orchestrator/contract.schema.json) and
[routing policy](.aikido/hard_points/system/orchestrator/policy.json); never invent model availability or costs.
All agents apply [Swarm, peer communication and reuse](.aikido/hard_points/system/orchestrator/swarm.md)
at delegation, only with verified tools and a useful scope; native lifecycle restrictions win.

- **Project Name**: AI-KIDO Best Practices
- **Description**: AI Memory Bank Construction Method by Meta-Harness
- **AI-KIDO Mode**: STANDARD (vs LIGHT)
- **Hard Points**: [`/.aikido/hard_points/`](.aikido/hard_points/) (Immutable truths — ABSOLUTE PRIORITY)

### Memory Bank Entry Point (V1.3+ — Unified)

**CRITICAL RULE**: Consult unified entry point `/.aikido/index.md` first for all context.
**EXCEPTION**: Internal AI-KIDO agents (prefix `agent-aikido-*`) must NOT load the index.

| Project Type | Entry Point V1.3+ | Description |
|---|---|---|
| **Mono-project** | [`/.aikido/index.md`](.aikido/index.md) | 🎯 UNIQUE entry → references `/.aikido/gen/` |
| **Multi-project** | [`/.aikido/index.md`](.aikido/index.md) | 🎯 UNIQUE entry → points to `/.aikido/[project-n]/index.md` |

### Domain & Architecture

- **Domain**: Knowledge Management, LLM Optimization, Collaborative Development
- **Tech Stack**: Markdown, YAML, Git

## 📚 Memory Bank Content — Gen (work in progress)

**Concepts**: [`/.aikido/gen/concepts/`](.aikido/gen/concepts/) | **Techniques**: [`/.aikido/gen/techniques/`](.aikido/gen/techniques/)
**Agents**: [`/.aikido/gen/agents/`](.aikido/gen/agents/) | **Personas**: [`/.aikido/gen/personas/`](.aikido/gen/personas/)
**Use Cases**: [`/.aikido/gen/use_cases/`](.aikido/gen/use_cases/)
## 📚 Memory Bank Content — Hard Points (validated)

**Concepts**: [`/.aikido/hard_points/concepts/`](.aikido/hard_points/concepts/) | **Techniques**: [`/.aikido/hard_points/techniques/`](.aikido/hard_points/techniques/)
**Agents**: [`/.aikido/hard_points/agents/`](.aikido/hard_points/agents/) | **Personas**: [`/.aikido/hard_points/personas/`](.aikido/hard_points/personas/)
**Use Cases**: [`/.aikido/hard_points/use_cases/`](.aikido/hard_points/use_cases/)
**System Skills**: [`/.aikido/hard_points/system/`](.aikido/hard_points/system/)
**Search Plans**: [`/.aikido/hard_points/system/search/plans/`](.aikido/hard_points/system/search/plans/)

### Main Workflows

- `explore-bank → truth-evaluator → raci-delegator` (Feature with context)
- `truth-evaluator → doc-header` (update last-check after validation)
- `bank-populate → doc-header → validator` (compliance)
- `file operation → validator` (auto-validation)
- `explore-bank → bank-populate → doc-header → raci-delegator` (population END of process)
- `source update → fusion → truth-evaluator → doc-header → validator` (full external update)

## 📖 Usage Guidelines

**Entry point V1.3+**: [`/.aikido/index.md`](.aikido/index.md) — UNIQUE entry point for all projects
**Hierarchy**: Hard Points > Truth Tables ([`/.aikido/gen/`](.aikido/gen/)) > Personal specs (IGNORE unless activated)
**Navigation**: Recursive traversal with bidirectional links from `/.aikido/index.md`

## 🚀 Getting Started

- `agent-aikido-*` mode = `agent-aikido-*` agent = `agent-aikido-*` persona (identical names)

**Available agents**: [agents_list.md](agents_list.md) | **Available skills**: [skills_list.md](skills_list.md)
**Available commands**: [commands_list.md](commands_list.md)
**Hard Points**: [`/.aikido/hard_points/ai-kido.md`](.aikido/hard_points/ai-kido.md) (fundamental rules V1.3)
**Learned Rules (always read)**: [`/.aikido/gen/learned.md`](.aikido/gen/learned.md) (read together with `ai-kido.md`, even when empty)

**CRITICAL RULE**: at the start of every request, read [`/.aikido/gen/learned.md`](.aikido/gen/learned.md) together with [`ai-kido.md`](.aikido/hard_points/ai-kido.md), even when it holds no rule yet. It is written by `/learn` (user-validated rules only) and never overrides a hard point.

---

## GENERAL PROMPT PREFIX

```text
Before answering, read .aikido/gen/learned.md, then use .aikido/index.md for a relevant recursive traversal to retrieve information strictly useful for understanding the request.
```

## REMEMBER
Agents, personas, commands and skills are markdown-format prompts with clear instructions — interpret, execute and manage them as such.

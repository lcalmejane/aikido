# Mapping AI-KIDO Memory Bank ↔ CLAUDE.md Standard

@AGENTS.md
@.aikido/hard_points/ai-kido.md
@.aikido/index.md
@.aikido/gen/learned.md

## Orchestrator

Claude Code retains native orchestration. The
[AI-KIDO orchestrator wrapper](.claude/agents/agent-aikido-orchestrator.md)
collaborates with it: it returns a JSON plan, runs direct tasks and validates
replies, while Claude Code dispatches the subagents. Kiro and Codex also keep
their native coordinators. The
[canonical persona](.aikido/hard_points/agents/agent-aikido-orchestrator.md)
leads only when no other general orchestrator exists, and all exchanges follow
the [JSON contract](.aikido/hard_points/system/orchestrator/contract.schema.json).

## 1. Core Concepts Mapping

| CLAUDE.md | AI-KIDO | Location | Key Mapping |
|-----------|---------|----------|-------------|
| **Skills** | **Skills** | `skills_list.md` | 1 Skill = 1 Skill |
| **Subagents** | **Personas** | `/.aikido/gen/personas/` | 1:1 enriched correspondence (skills, thinking mode, style) |
| **Slash Commands** | **Commands** | `.aikido/hard_points/commands/` and `commands_list.md` | |
| **MCP Resources** | **Hard Points + Use Cases** | `/.aikido/hard_points/` + `/use_cases/` | Resources → Hard Points (immutable) + Use Cases (scenarios) |

### Mapping Details

**Available agents**: [agents_list.md](agents_list.md)
**Available skills**: [skills_list.md](skills_list.md)

**Subagents → Personas**

- `tools` → Mapped permissions: Read→read, Write→edit, Bash→command, Browser→browser
- `model` → Inherited from context
- Auto-configured in `.roomodes`

**AI-KIDO Specific Commands**

- `/init-aikido`, `/create-persona`, `/create-command`, `/analyse-project`, `/analyse-aikido`, `/maj-aikido`, `/init-glossaire`, `/check-truth`, `/list-command`, `/clean-index`, `/reindex-projet`, `/validate-analyse-plan`, `/create-search-plan`, `/validate-search-plan`, `/create-analyse-plan`, `/skill-manage`, `/learn` → See [.aikido/hard_points/commands/](.aikido/hard_points/commands/)

## Workflows and Orchestration

```mermaid
sequenceDiagram
    User->>Claude: Request
    Claude->>Index: Read /.aikido/index.md [V1.3+]
    Index->>Concepts: Recursive navigation
    Concepts->>Techniques: Bidirectional links
    Techniques->>Personas: Activate appropriate persona
    Personas->>UseCases: Reference use cases
    UseCases->>HardPoints: Validate constraints
    HardPoints->>Claude: Full context
    Claude->>User: Enriched response
```

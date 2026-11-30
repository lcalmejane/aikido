---
name: create-persona
description: "Create an AI-KIDO expert persona or technical agent interactively. Do NOT use to compile an agent from an existing use case."
hosts: all
---

# /create-persona

## Fiche

Gather an expert persona's skills and style, or a technical agent's precise
mission and limits. Preview and validate the source persona, its required
mapping and registry changes before creation. Respect host permissions and
never overwrite an existing persona or mapping.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Preparation

Use scoped host file actions and, when needed, a direct Node process action;
do not use a shell or presume a host tool name.
List existing personas under `.aikido/gen/personas/` to identify duplicates:
use `agent-aikido-projet-index` only if its index is current; otherwise use
scoped directory and file reads. Report read failures. Show names and
descriptions, then ask whether to create a distinct persona.

Ask the user to select **expert** (anthropomorphic) or **technical**. For both,
collect a name, specialization, kebab-case slug, role, responsibilities,
forbidden actions and required permissions. Validate the slug and check all
destination paths and `agents_list.md`; on conflict offer a different slug,
never overwrite. Propose an emoji suited to the role, with a neutral fallback.

- **Expert**: ask for technical and methodological skills, application
  domains, thinking style, priorities, reasoning and communication style.
  Ask for required read, edit, browser or command permissions.
- **Technical**: ask for its atomic task, scope, strict exclusions, required
  tools, input/output format, use cases, optional color and model choice.
  Default to `inherit`; do not invent available models or override an explicit
  user choice. Declare only tools and permissions the host actually supports.

## Common requirements

All generated personas, agents and mappings link to the shared
[Swarm and reuse policy](.aikido/hard_points/system/orchestrator/swarm.md), with correct paths
relative to each output file. At delegation or a collaboration brief, consider
useful parallelism, verified peer/relay tools and same-task context retention.
Clean reuse requires a real verified host reset; otherwise use fresh context.
The coordinator passes `task.context.collaboration`; the worker verifies its
own tools and scope. Do not copy the full policy or add permissions for Swarm.

Each persona has a REMEMBER section stating its role, what it must do and what
it must not do. For an `agent-aikido-*` internal agent only, include in both
the persona and mapping the instruction not to load `.aikido/index.md` and to
read the relevant hard points directly. Do not apply that exclusion to other
agents.

## Drafts

Create an expert source persona at `.aikido/gen/personas/<slug>.md`, using the
following structure and the user's actual choices:

```markdown
# [name] - [specialization]

## Agent Identity
[role and specialization]
## Agent Skills
[expertise, methodologies and application domains]
## Thinking Style
[approach, priorities and reasoning]
## Communication Style
[expression, pedagogy and detail]
## Permissions
[approved permissions]
## Collaboration and lifecycle
Apply [Swarm and reuse](.aikido/hard_points/system/orchestrator/swarm.md):
use verified peer/relay tools and same-task context where useful; clean reuse
requires a verified host reset, otherwise use fresh context.
## REMEMBER: Scope and Limits
[role, required responsibilities and forbidden actions]
```

For a technical agent, create the full source at the same persona path with
frontmatter (`name`, `description`, `tools`, `model`, optional `color`) and a
strict scope, strategy, factual output and REMEMBER section:

```markdown
---
name: [slug]
description: [trigger, purpose and exclusion]
tools: [approved tools]
model: [approved model or inherit]
---

## Core Responsibilities
[atomic mission, responsibilities, limits, strategy and output]
## Collaboration and lifecycle
Apply [Swarm and reuse](.aikido/hard_points/system/orchestrator/swarm.md):
use verified peer/relay tools and same-task context where useful; clean reuse
requires a verified host reset, otherwise use fresh context.
## REMEMBER: Scope and Limits
[role, required responsibilities and forbidden actions]
```

For a technical agent also create `.claude/agents/<slug>.md` as an actionable
mapping with matching frontmatter, the internal warning only when applicable,
use and non-use cases, examples and input/output. Its full specification is the
source persona:

```markdown
---
name: [slug]
description: [same description]
tools: [same approved tools]
model: [same model]
---

# [name]
**Full specification**: [source persona](.aikido/.aikido/gen/personas/[slug].md)
**Collaboration**: follow [Swarm and reuse](.aikido/.aikido/hard_points/system/orchestrator/swarm.md);
use verified tools, retain same-task context, and require a verified host reset
for clean reuse; otherwise use fresh context.
## When to Use
[use cases and exclusions]
## Input and Output
[supported formats and examples]
```

Adapt the templates to the selected role; do not generate fabricated timings,
token counts, tools or capabilities. A mapping is not a substitute for the
full technical persona. Report unsupported host-specific fields rather than
claiming they are active.

## Approval, creation and integration

Preview complete proposed files, target paths, permissions and registry
changes. Obtain explicit approval, then create the persona and, for technical
agents, its mapping. Stop on collisions or write errors; report any files
already created without silently undoing unrelated work. Update
`agents_list.md` with a minimal edit; if only replacement is available, check
for concurrent changes before writing.

Validate applicable hard points, links, line limits, scope, frontmatter,
permissions and the conditional internal-agent warning. Use
`agent-aikido-validator` if available; otherwise report the checks actually
performed and any missing validation.

When exposing either type as an agent, invoke
`.aikido/hard_points/system/host-sync/host-sync.mjs` directly with Node and
`--dry-run`, show planned wrapper changes, and apply only after separate
approval. Preserve customized-wrapper conflicts; report `runtime-missing` and
ask the user to run `aikido sync` once. Do not hand-write other host mappings.
Report created and modified paths, validation, synchronization status and any
remaining problems; do not claim activation without evidence.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

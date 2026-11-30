---
name: create-command
description: "Create an AI-KIDO command interactively, with duplicate detection and relevant Memory Bank references. Do NOT use to optimize an existing command or create a persona."
hosts: all
---

# /create-command

## Fiche

Create a new command from an approved name, purpose, inputs and outputs.
Identify similar commands, relevant resources and useful specialists; preview
and validate the command and its integration before writing. Do not overwrite
an existing command or claim that a host has installed it without evidence.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Usage

`/create-command [description] [--verbose]` starts the guided workflow.
An initial description does not replace the required choices and confirmation.

## Capability gates

Apply the Kimono capability gate first:
[search skill](.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate).
Discover this executor's actual tools and pass verified names to the feature
gate. Use covered Kimono retrieval when available, otherwise scoped native
search and explicit fallback; forward verified status and bindings to workers.

Before analysis run the [/check-cli feature gate](check-cli.md#rtk-detection-for-command-optimization)
with `--check --detect-features --dry-run` using the actual host. Pass its
`featureFlags.rtk` to agents: ON permits only supported substitutions that preserve output;
OFF uses original commands. Native tools, exact comparisons, parsers and
exhaustive inventories remain unchanged. Report detection errors, never
convert them to OFF. Generated commands rediscover their own executor's tools
and retain the RTK gate and OFF fallback, not this machine's flags or bindings.
Refresh the gate without `--dry-run` only after approval and before writing;
revisit proposals if availability changed. Preview or cancellation writes
neither project files nor feature state.

## Workflow

1. Ask for a kebab-case name, one-line description and specification: problem,
   inputs, outputs and main use cases. Confirm them with the user. Reject an
   invalid name or empty description; never create a file at an unsafe path.
2. Search `.aikido/hard_points/commands/` and `commands_list.md` for existing
   commands with the same or related purpose. Show matches and differentiation.
   For an exact duplicate, stop and propose using or modifying the existing
   command. For related commands offer to stop, revise the proposal, merge
   separately, or create a distinctly scoped command; require the user's choice.
3. Identify relevant non-internal expert personas under
   `.aikido/gen/personas/` and present their roles and proposed phases for
   selection. Identify applicable hard points, concepts, techniques and use
   cases with source links. Inspect `agents_list.md` for useful internal
   agents. Use bounded direct reads or an authorized `agent-aikido-explore-bank`
   as appropriate; missing specialists or resources are reported, not invented.
   Preserve the hard-point priority and use `bank-populate` only at the end.
4. Draft `.aikido/hard_points/commands/<name>.md` from the approved scope.
   Include a triggering description with a clear exclusion, purpose, usage and
   supported arguments, applicable linked resources, ordered actions, verified
   agents and their responsibilities, outputs, error handling and related
   commands. Include dry-run or verbose options only when actually supported.
   Declare host availability only when verified. Observe the 1,000-line
   command limit and the current Node tooling standard for generated tools.
   Never invent performance gains, executable tools, host capabilities or
   permissions.
5. Preview the full proposed command and all files to create or change,
   including integration and any existing conflicts. Obtain explicit approval;
   allow revision or cancellation. Validate frontmatter, Markdown, line limit,
   links, agent availability, workflow, RTK fallback and Kimono discovery.
   Invoke `agent-aikido-validator` if available; otherwise perform supported
   checks directly and report what was not checked. Fix blocking violations
   before creation; warnings must be shown and resolved or explicitly accepted.
6. After approval and feature-gate refresh, create the canonical command and
   its `.roo/commands/<name>.md` and `.claude/commands/<name>.md` reference
   stubs when applicable. Each stub names the command and points to its
   canonical file. Preserve existing files; on a collision or write failure,
   stop and report exactly what was created or remains. Never overwrite or
   silently roll back unrelated changes.
7. Update `commands_list.md`, relevant command references in `CLAUDE.md`, and
   the commands section of `README.md` if present, preserving unrelated
   content. Use `agent-aikido-maj-md-index` when available or report any
   integration that could not be completed. Then invoke
   `.aikido/hard_points/system/host-sync/host-sync.mjs` directly with Node and
   `--dry-run`, show its plan, and run it without `--dry-run` only after
   separate approval. Report per-host `results[].status`; preserve conflicts.
   For `runtime-missing`, tell the user to run `aikido sync` once.
8. Report created and modified paths, validation and host-sync results,
   conflicts and remaining checks. Recommend a dry-run only if the generated
   command supports it. A failed or unchecked validation or synchronization
   must not be reported as successful installation.

Use `/optimize-command-with-aikido-agents` to optimize an existing command and
`/create-persona` to create a missing expert persona.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

---
name: create-skill
description: "Create an AI-KIDO skill skeleton interactively, optionally packaging an existing command. Do NOT use to install an external skill or create an agent."
hosts: all
---

# /create-skill

## Fiche

Create a reviewed skill definition and selected supporting files under
`.aikido/hard_points/system/`, then register it. Ask before any file write
or host synchronization. Do not silently overwrite an existing skill or claim
that a skeleton implements behavior it does not yet provide.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Preparation

Require an AI-KIDO project, `skills_list.md` and the system skill directory.
Use scoped host file actions and [scope-first](.aikido/hard_points/system/search/scope-first.md).
Inspect existing command names and descriptions in
`.aikido/hard_points/commands/` and optional `.roo`/`.claude` directories;
report read errors and missing optional directories. List existing skill
directories and their `SKILL.md` descriptions.

Ask whether to create a new skill, package an existing command, inspect an
uncertain match, or extend an existing skill. For packaging, read the selected
source and propose its name, description and instructions; retain a source
reference. For extension, explicitly select the existing skill and preview its
changes rather than creating a duplicate.

## Questionnaire

Collect and confirm:

1. A unique safe kebab-case name, one-sentence trigger description and
   category (analysis, generation, validation, search or user-defined).
2. Ordered execution instructions, expected inputs, output format and
   dependencies. Default executable tooling is Node.js 24+ with built-ins;
   another runtime requires a user-justified documented exception.
3. Optional associated AI-KIDO agents, selected only from actual availability.
4. Which supporting files are needed: `references/`, `examples/`, `scripts/`,
   `templates/`, and `documentation/`; `SKILL.md` is mandatory.

Check `.aikido/hard_points/system/<name>` before creating. On a conflict, ask
for a different name or a separately approved extension; never overwrite.
Resolve missing or invalid values with the user.

## Draft and create

Draft `SKILL.md` with a triggering description, name, version, category,
numbered instructions, inputs/outputs, dependencies, usage, limits, associated
agents and a source-command reference when applicable. Follow progressive
disclosure and the [skill standard](.aikido/hard_points/system/Skills.md): concise metadata,
instructions and resources loaded only when needed. Declare statelessness only
when true.

For selected files provide:

- `references/README.md`: overview, inputs, outputs, constraints and links.
- `examples/README.md`: at least two input/expected-output examples.
- `scripts/helper.mjs` and `scripts/helper.test.mjs`: follow the
  [Node tooling standard](.aikido/hard_points/system/Skills.md#default-tooling-standard-nodejs):
  exported pure core and thin main, built-ins only, bounded JSON output,
  explicit error and nonzero exit, and `node --test`. Check the available Node
  version; retain the 24+ baseline. No new shell, Python or PowerShell entry
  point without a documented exception.
- `templates/template.txt`: named sections and variables.
- `documentation/documentation.md`: architecture, flow, decisions, limitations
  and history.

Preview the complete draft, file list, registry edit and any existing
conflicts. Obtain explicit approval before creating or modifying files.
Preserve unrelated content. On a collision or write error stop and report
the files already written; do not silently overwrite or roll back unrelated
changes. Add the approved skill to `skills_list.md` in alphabetical order.
Validate the new files, links and any executable scripts; report failures and
checks that were not performed.

## Host synchronization and report

Invoke `.aikido/hard_points/system/host-sync/host-sync.mjs` directly with Node
and `--dry-run`, show planned wrapper changes, and apply only after separate
approval. Do not write host directories by hand. Report each
`results[].status`; preserve customized-wrapper conflicts and report
`runtime-missing` with the option to run `aikido sync` once.

Report the created or modified paths, validation and synchronization results,
limitations and remaining steps. Do not claim installation or working
functionality without evidence.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

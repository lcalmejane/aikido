---
name: validate-analyse-plan
description: "Validate an analysis plan's structure and report limitations. Do NOT use to create plans or private task tracking."
globs: .aikido/hard_points/system/analyse/plans/**/*.md
hosts: all
---

# /validate-analyse-plan

Apply the [analyse skill](.aikido/hard_points/system/analyse/SKILL.md). Read-only except `--report`: preview the report path and get confirmation before saving.

## Fiche

- **Role**: validate against the analysis template; Node.js 24+ required.
- **Input**: selected plan and optional explicit project scope.
- **Output**: Markdown report, optionally saved under `.aikido/spec/`.
- **Boundary**: no private task changes; `/aikido-import-plan` is separate and
  requires approval for both creation and instantiation.

## Workflow

1. Reference `.aikido/hard_points/system/analyse/plans/README.md` and
   `.aikido/hard_points/commands/analyse-project.md`. From project root list
   plans using `node .aikido/hard_points/system/plan-validation/validate.mjs analyse list`;
   ask for a listed relative path or a custom path.
2. Run `node .aikido/hard_points/system/plan-validation/validate.mjs analyse validate "PLAN_PATH" --report`.
   Pass the selected path as one argument, never evaluate plan text as shell
   code. Relative names resolve under analysis plans; `.aikido/...` is relative
   to project root. `--report` creates a new timestamped Markdown report under
   `.aikido/spec/` without overwriting; omit it to print only.
3. Optionally ask to test an explicitly selected project with
   `--project "PROJECT_PATH"`. This only counts literal extensions from the
   sources section; it skips symlinks and standard generated/vendor folders.
   Git evaluates `.gitignore`, including nested rules and negations, and
   failures abort. Arbitrary plan exclusions and plan code are not executed.
   Report the chosen scope and exclusions.
4. If Node.js 24+ or `validate.mjs` is unavailable, stop and report it.
5. Present blocking errors, warnings and recommendations. If requested, offer
   complementary `agent-aikido-validator` review of rules, links and coherence.

## Criteria and limitations

Blocking: valid Version/Date/Type/Nature/Depth; nonempty Overview, Selection
Criteria, Sources, Agents, Extraction Strategy, Full Workflow and Output Format;
nature/depth/context and source code/documentation/configuration mentioned;
`explore-code` and `validator` plus specialized prompts; Mermaid workflow and
Markdown output example. Nature/path, depth filename, exclusions, metadata,
diagram styles and output categories are warnings. French `survol`/
`approfondi`, English `overview`/`deep`, `Profondeur` and `Complete Workflow`
are recognized; generic Nature need not match a path or include a number.

Headings inside fences are ignored. Textual heuristics do not prove semantic
correctness of prompts, links, README compatibility, execution phases,
metadata, diagrams or results. The optional count does not verify source
directories or detection patterns. Follow [scope-first](.aikido/hard_points/system/search/scope-first.md).
Score = percentage of checks passed; warnings reduce it and blocking failures
make the plan non-compliant. Exit codes: 0 no blocking errors, 1 blocking
errors, 2 invocation/I/O error. Identical inputs give identical report content;
the saved filename contains current time.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

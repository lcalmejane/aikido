---
name: validate-search-plan
description: "Validate a code search plan's structure and report limitations. Do NOT use to create plans or private task tracking."
globs: .aikido/hard_points/system/search/plans/**/*.md
hosts: all
---

# /validate-search-plan

Apply the [search skill](.aikido/hard_points/system/search/SKILL.md). Read-only: no preview needed; confirmation is asked before an optional project scan.

## Fiche

- **Role**: validate without modifying a search plan; Node.js 24+ required.
- **Input**: selected plan and optional explicit project scope.
- **Output**: Markdown report, errors, warnings and actionable recommendations.
- **Boundary**: no private task changes; `/aikido-import-plan` is a separate
  workflow requiring approval for both creation and instantiation.

## Workflow

1. Reference `.aikido/hard_points/system/search/plans/README.md` and
   `.aikido/hard_points/agents/agent-aikido-explore-code.md`. From project
   root list plans using `node .aikido/hard_points/system/plan-validation/validate.mjs search list`;
   ask for a listed relative path or a custom path.
2. Run `node .aikido/hard_points/system/plan-validation/validate.mjs search validate "PLAN_PATH"`.
   Pass the selected path as one argument; never evaluate plan text as shell
   code. Relative names resolve under search plans; `.aikido/...` is relative
   to project root.
3. Optionally ask to test an explicitly selected project with
   `--project "PROJECT_PATH"`. This counts literal extensions from the plan,
   skips symlinks and fixed generated/vendor directories and uses Git for
   `.gitignore`, including nested rules and negations; Git failures abort.
   Arbitrary plan exclusions, patterns and import resolution are not executed.
   Report scope, exclusions and limitations.
4. If Node.js 24+ or `validate.mjs` is unavailable, stop and report it.
5. Present the report, blocking errors, warnings and recommendations. Do not
   infer production readiness from a score.

## Criteria and limitations

Blocking: valid Version/Date/Type, file extensions, identifiable search method,
imports and declarations regex examples, and an output section with a fenced
example. Overview, language, exclusions, extension strategy, context,
performance, usage, output categories and line numbers are recommendations;
the generic fallback may omit Language. Headings inside fences are ignored.

`regex javascript` (`js`/`ecmascript`) syntax errors block. For undeclared or
other dialects JavaScript compatibility is a warning, not proof of dialect
validity. Explicit `regex pcre`/`pcre2` uses `pcre2grep`: invalid syntax
blocks; unavailable or failing tooling yields an unknown warning. Capture
groups, semantics, agent execution, README/agent compatibility, import
resolution and example safety require manual review. Global find/grep examples
are not required; follow [scope-first](.aikido/hard_points/system/search/scope-first.md).

Score = percentage of checks passed; warnings reduce it and blocking failures
make the plan non-compliant. Exit codes: 0 no blocking errors, 1 blocking
errors, 2 invocation/I/O error. Identical inputs give deterministic results;
optional counts depend on the chosen project.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

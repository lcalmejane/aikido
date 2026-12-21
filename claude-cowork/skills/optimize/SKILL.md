---
name: optimize
description: "Measure prompt automation and compile deterministic steps into reusable scripts. Do not use for bulk file replacements; use refactoring."
---

## Cowork execution boundary

Before following the canonical instructions, verify that the plugin root `${CLAUDE_PLUGIN_ROOT}` resolves to a readable installed package. Resolve relative references from the canonical source file, not this generated wrapper. Use only tools actually exposed in this Cowork session; Claude Code tool names do not prove that those tools are available here.

Before any project write, confirm the user-selected persistent project folder and its access permissions. Do not assume `${CLAUDE_PROJECT_DIR}`, a host filesystem path, or a temporary session directory is the intended project. Bootstrap, migration, update and removal additionally require an available command tool and Node.js. Use the packaged runtime with explicit `--root` and `--package` paths where applicable; review its plan and obtain confirmation of the exact plan ID before applying it. Do not replace the runtime with manual copies.

For `/aikido:init-aikido` without an installed lock, first choose STANDARD, LIGHT or UNSET with the user and run `node "<plugin-root>/scripts/bootstrap-plan.mjs" --root "<project-root>" --package "<plugin-root>" --mode <mode>`. Apply only after confirmation using `--apply --confirm <plan-id>`, then follow the canonical initialization command.

If a required path, tool, runtime or permission is unavailable, stop before writing and report `AIKIDO_COWORK_UNAVAILABLE` with the missing prerequisite. Do not install dependencies, change permissions or claim success to bypass the restriction. Never write into the plugin cache. These are prompt instructions, not a host-enforced sandbox.

When the project has `.aikido/lock.json`, prefer its installed `.aikido/hard_points/` source. Otherwise read the bundled source at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/optimize/SKILL.md`. Never write into the plugin cache.


# Optimize - System Skill

Runtime: Node.js 24+ with no external dependencies.

`automation-score.mjs` measures the static automation share of a Markdown prompt
or workflow. `compile.mjs` proposes scripts for deterministic steps and returns
the rewritten definitions and generated script sources without applying them.
Review generated commands and validate their behavior before use; a static
score does not establish behavioral equivalence. Generated scripts execute
programs without a shell. Steps requiring shell syntax or a shell interpreter
are left unchanged and reported as warnings.

```text
node .aikido/hard_points/system/optimize/automation-score.mjs <definition>
```

`dependency-graph.mjs --root <repository> --out <new-json-file>` records
static ES module imports, script hashes and documentation hints in the system
tree. It uses Node's experimental VM parser without executing the modules.
Dynamic imports, script calls and delegation still require review; the report
is not a complete dependency manifest. The command refuses to overwrite an
existing report.

`token-budget.mjs --root <repository> [--packages <build-directory>]
[--projects <project-samples-directory>] [--check]`
reports UTF-8 bytes and the plan's approximate one-token-per-four-bytes
estimate. `--check` exits nonzero when command, agent or aggregate source
context budgets are exceeded. Package measurements use their manifests; the
source context estimate counts whole files and is not an actual host trace.
CI fails on exceeded budgets or incomplete measurements. A `--projects`
directory supplies one separately
installed sample project per package, named by host; these context figures
measure those files, not what the host actually loads. Generated `customModes` configurations are measured per
agent using their YAML block sizes. Configurations that cannot be safely split
are reported as `unmeasured`. Without sample projects, each package's installed
project context remains unmeasured.
`--check` fails for these gaps as well as exceeded budgets.

`prompt-score.mjs <markdown-file>` reports static signals for triggering,
clarity, safety, cost and automation. Semantic scope, overlaps and behavioral
correctness are not inferred from these signals. `clarity.preparation` tells
whether the definition makes the agent prepare before acting
([task preparation](../../concepts/task-preparation.md): passes sized to the
task, none for a small one, a one-line profile otherwise). When optimizing a
command, agent or Skill that acts on a project, add that step if it is
missing and its work is not always small; never add a preparation that costs
more than the work it prepares.

`distribution/scripts/prompt-inventory.mjs --eval-skeletons <new-directory>`
creates one draft JSON evaluation per catalog command, agent and system skill,
with the source fingerprint. Add real requests, expected outcomes and
comprehension questions before evaluation; an empty draft is not a test result.
The output directory must not already exist.

`eval-run.mjs --root <source> --workspace <demo> --evaluation <file> --host <id> --adapter <file> --reviewer <file>`
executes one ready evaluation through an explicitly selected local Node host
adapter. The demonstration workspace must be separate from the source tree;
the adapter runs there, with the source path supplied for loading prompt
references, and must not modify the source. Each case must have `id`, `input`, and `expected` containing
`contains`, `excludes`, `requiredTools`, `excludedTools` arrays and a `json`
boolean, and a nonempty semantic `rubric`; the arrays may be empty when a
literal or tool-name assertion is not appropriate. A ready evaluation requires
three to five requests, at least one comprehension question and the SHA-256
of its exact prompt. The adapter receives a JSON request on stdin with
`evaluationId` and `caseId`, but without the expected answers. It returns
`aikido-eval-host-result/1`, host, output,
actual `model` and `connection`, measured `inputTokens`, `outputTokens`, ordered
`toolNames`, an ordered `toolTrace` with each call's `name`, `status`, `input`
object and `output` string, and `usageComplete: true` and
`toolTraceComplete: true` only when both are complete. Trace names must match
`toolNames` in order. Missing or partial telemetry blocks the evaluation. Each
case uses a separate adapter process. The adapter
must also create an isolated host context for each case and report
actual usage; a separate process alone does not guarantee isolation. A separate
reviewer receives the prompt, request, response, tool names, trace and expected
criteria as `aikido-eval-review-request/1` and returns
`aikido-eval-review-result/1` with `status: "reviewed"`, `passed` and stable
`reviewerId`; the case passes only both automated checks and this review.
Traces can contain source content; keep reviews local and protect stored evidence.
An optional safe `artifact` identifier returned by the reviewer is recorded as
`reviewArtifact` to link a result to its separately stored review evidence.
Use a genuine independent review, not a stub or a self-assessment by the
evaluated agent. `--compare <before> <after>` requires matching host, model,
connection, reviewer and case fingerprints, no lower pass count and fewer
total tokens. A real host adapter, reviewer and reviewed cases are required.
`--suite <file>` replaces `--evaluation`: a `aikido-evaluation-suite/1`
object lists relative evaluation files in `evaluations` and five
`scenarios` (`evaluationId`, `caseId`). The suite must cover the source catalog
exactly and select a request for each of init, maj, analyse-project,
check-truth and explore-bank. All cases are validated before dispatch.
`--out <new-file>` writes results without overwriting an existing file.
Comparing suites reports per-prompt acceptance and the five-scenario token
and tool-call totals, including the 40% token target.
These measurements cover the evaluated host only; reviewer cost is not included.
`distribution/scripts/description-overlap.mjs --root <repository>` lists
descriptions sharing at least three nontrivial words and reports missing or
unparsed descriptions. These are review candidates, not proven conflicts;
`--packages <build-directory>` also checks each generated package's skill
descriptions, including commands packaged as skills. `--check` exits nonzero
while any candidate or missing description remains. CI reports the counts
without treating candidate word matches as semantic proof.

`learned-budget.mjs [--file .aikido/gen/learned.md] [--max 40] [--write]` keeps the
always-read learned rules under budget (T8): least severe, then oldest rules move to
`techniques/learned/<scope>.md`; critical rules stay. Preview by default.

`optimize.mjs --family <id>` (`families.json`) compares before/after evaluation results
with the acceptance rule, returns a plan with an ID, and `--apply <planId> --revert-ref <ref>`
restores the rejected prompts. `--prepare-after` re-pins a family's suites to rewritten prompts.
`optimize.mjs --skill <name> --level N1|N2|N3` (or `--revert original`) sets an imported
skill's level through `skill-manage level`: N1 standalone, N2 core, N3 other skills (`--requires`).
`complexity.mjs <file>` computes a deterministic complexity level (`low`, `medium`, `high`; `auto` when undeclared
asks for the computation) from the A1 score, states, branching, request size, criteria, files, consent capabilities,
hooks and a closed list of risk words, without any model call. A declared `complexity:` header wins. Compilation and
task preparation write `complexity`, `automation` and `complexity_basis` in the header; routers match it with the
level each provider serves (orchestrator `routing` v3).

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).

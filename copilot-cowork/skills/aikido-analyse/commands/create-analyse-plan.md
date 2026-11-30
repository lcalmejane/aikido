---
name: create-analyse-plan
description: "Create a project analysis plan interactively for /analyse-project. Do NOT use to validate a plan or create private task tracking."
globs: .aikido/hard_points/system/analyse/plans/README.md, .aikido/hard_points/commands/analyse-project.md
hosts: all
---

# /create-analyse-plan

Apply the [analyse skill](.aikido/hard_points/system/analyse/SKILL.md).

## Fiche

- **Role**: create a shared analysis plan for `/analyse-project`.
- **Input**: category/subtype, depth, agents, sources and extraction strategy.
- **Output**: plan and README entry, creation checklist and next actions.
- **Boundaries**: never overwrite an existing plan; do not convert or move it
  into private tasks. Offer `/aikido-import-plan` separately with user approval.

## Workflow

1. Read `.aikido/hard_points/system/analyse/plans/README.md` and
   `.aikido/hard_points/commands/analyse-project.md` with host file actions.
   The README template and command's supported analysis types are authoritative;
   stop if either prerequisite is missing.
2. Ask category and subtype: architectural C1–C4; technical stack-general,
   backend, frontend, infrastructure or security; functional general, domain,
   use-cases or workflows; methodological UML2, RUP, agile or DevOps. Ask depth:
   1 survey (overview), 2 standard (relationships/issues), 3 in-depth
   (implementation/anti-patterns), 4 expert (audit/refactoring/ROI).
3. Ask which agents to activate: `explore-code` and `validator` are mandatory;
   `explore-all`, `truth-evaluator`, `bank-populate` are optional at depth ≥2,
   and `raci-delegator` when RACI is enabled. Default to the mandatory pair.
   Ask for priority sources and extraction strategy: standard, targeted,
   patterns or custom. Suggest sources: C1 README/ARCHITECTURE/docs; C2
   src/docker-compose; C3 src/lib/components; C4 matching source files;
   backend src/api, src/services, config; frontend src/components, src/views,
   src/assets; infrastructure docker-compose, .github, terraform; security
   src, config, .env.example; functional src/docs/business; methodological
   docs/.github/README; otherwise src/docs/config. Allow customization.
4. Resolve `.aikido/hard_points/system/analyse/plans/{category}/{sub-type}/plan-{depth}.md`,
   or `{category}/plan-{depth}.md` without subtype. Prepare the content using
   the README and [generation reference](references/create-analyse-plan-template.md).
   Preview type, depth, path, sources, agents and strategy; ask confirmation
   before creating directories or files. Use host actions; leave existing plans
   untouched.
5. Report the path and update the README's Available Plans section with a host
   edit action, preserving unrelated content. Do not claim a script ran.
   Show a checklist: plan, metadata and mandatory sections created; customize
   agent prompts, search patterns and examples, and test on a real project.
   Recommend running `/analyse-project` at the selected nature and depth,
   validating results and adjusting.
6. Ask whether to open the plan; use only a host-provided editor action. If
   unavailable, return the path instead of running an editor command.

Expert requests may provide `--type=architectural/c1 --depth=2`; clone requests
may use `--clone=architectural/c1/plan-standard.md --target=architectural/c2`.
Resolve missing choices and confirm before writing. If host file actions are unavailable, stop and report it.
Standard strategies are a
starting point; TODOs require customization.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).

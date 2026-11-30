# AI-KIDO for Devin

Devin Desktop (formerly Windsurf), Devin CLI and Devin Cloud share this package. Commands are user-invoked Skills in `.devin/skills/`; custom subagents are in `.devin/agents/`; `AGENTS.md` is the project entry point.

## Install into a project

Preview the bootstrap plan from the project directory:

```text
node /path/to/aikido-package/scripts/bootstrap-plan.mjs  --root /path/to/project --package /path/to/aikido-package --mode STANDARD
```

Review the plan and apply it using its returned ID:

```text
node /path/to/aikido-package/scripts/bootstrap-plan.mjs  --root /path/to/project --package /path/to/aikido-package --mode STANDARD  --apply --confirm <plan-id>
```

Use `LIGHT` or `UNSET` to choose another project entry point. The bootstrap
plan lists the project files that will be installed.

## Use in Devin

Type `/` and the command name, for example `/init-aikido`. In Devin Cloud, use `@skills:<name>`.

## Update or remove

Use `scripts/update-plan.mjs` from the package version you want to install to
preview an update. Review the plan and confirm it with
`--apply --confirm <plan-id>`. Add `--migrate` for a project without an
AI-KIDO lock.

To remove AI-KIDO integration files while retaining project knowledge, preview
and confirm an uninstall:

```text
node /path/to/aikido-package/scripts/update-plan.mjs --root /path/to/project --uninstall
node /path/to/aikido-package/scripts/update-plan.mjs  --root /path/to/project --uninstall --apply --confirm <plan-id>
```

Official references:

- [Devin](https://kiro.dev/docs/cli/)
- [Skills](https://kiro.dev/docs/skills/)
- [Custom agents](https://kiro.dev/docs/custom-agents/)
- [Sub-agents](https://kiro.dev/docs/custom-agents/subagents/)
- [Steering](https://kiro.dev/docs/steering/)
- [Permissions](https://kiro.dev/docs/permissions/)

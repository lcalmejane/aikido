# AI-KIDO for AWS Transform custom (atx)

The package installs the Skills useful to a transformation in `.aws/atx/skills/`, including `aikido-memory-bank`, which points atx to the project Memory Bank. It adds no command and no agent: atx has neither. Requires atx 2.0 or later and Node.js 24+.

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

## Use in atx

`atx custom def exec -n <name> -p .` discovers the Skills. In interactive mode, give the repository path first. To drive atx from another assistant, use the `aikido-atx` Skill.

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

- [atx](https://kiro.dev/docs/cli/)
- [Skills](https://kiro.dev/docs/skills/)
- [Custom agents](https://kiro.dev/docs/custom-agents/)
- [Sub-agents](https://kiro.dev/docs/custom-agents/subagents/)
- [Steering](https://kiro.dev/docs/steering/)
- [Permissions](https://kiro.dev/docs/permissions/)

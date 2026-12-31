# Task Store CLI commands

Loaded on demand from [SKILL.md](../SKILL.md). Run from the Task Store directory.

- `node <task-store-dir>/task.mjs task store init|doctor|reconcile`
- `node <task-store-dir>/task.mjs task workflow create|update|register|validate|list|show ...`
- `node <task-store-dir>/task.mjs host status` shows whether Tatami Core Agent is used; `workflow save|delete|sync` and card commands then go through it, otherwise they work locally.
- `node <task-store-dir>/task.mjs plan import --source <workspace-relative-plan-path> [--workflow <id> --workflow-version <version>]`
- `node <task-store-dir>/task.mjs plan import --source <workspace-relative-plan-path> --confirm-create --expected-sha256 <reviewed-source-hash> --expected-workflow-sha256 <reviewed-workflow-hash>`
- `node <task-store-dir>/task.mjs plan import --plan-id <id> --revision <reviewed-revision> --confirm-instantiate`
- `node <task-store-dir>/task.mjs task plan create|list|show|update|instantiate ...`
- `node <task-store-dir>/task.mjs task plan batches --file <plan.json>` tells when each task can start (`tasks: [{ key, touches, dependsOn }]`): as soon as those of its `after` are finished; it writes nothing
- `node <task-store-dir>/task.mjs task create|list|show|update|link|transition|accept ...`
- `node <task-store-dir>/task.mjs task next [--backlog <id>]` tells which cards can start together, and what the others wait for
- `--checked-writes` on `plan batches`, `next` and `finish`: files in common hold nothing back ([condition](../SKILL.md#local-path-the-store-organises-the-agents-of-this-cli-work))
- `node <task-store-dir>/task.mjs task start|brief <id>` starts a card, or only shows the brief of its agent
- `node <task-store-dir>/task.mjs task verify <id> --criterion <id> --evidence <text>` records one proof
- `node <task-store-dir>/task.mjs task deliver <id> --file <{ summary, proofs }>` (or `--summary <text>`) records the delivery
- `node <task-store-dir>/task.mjs task finish <id> --score <0-10> --reason <verdict>`, or `--person-said <words>` for a human review
- `node <task-store-dir>/task.mjs task schedule <id> --at <ISO-with-offset> --timezone <IANA> --revision <n>`
- `node <task-store-dir>/task.mjs task schedule-result <id> --file <host-outcome.json> --revision <n>`
- `node <task-store-dir>/task.mjs task host-command prepare-create --file <private-submission.json> --service-file <authenticated-descriptor.json>`
- `node <task-store-dir>/task.mjs task host-command prepare-schedule --file <private-submission.json> --service-file <authenticated-descriptor.json> --task-file <actual-host-result.json> [--task-id <id>]`
- `node <task-store-dir>/task.mjs task run --due` (preview only)
- `node <task-store-dir>/task.mjs task pause|resume|cancel|archive|restore ...`
- `node <task-store-dir>/task.mjs task purge-preview`, then `purge --confirm-token <token>`

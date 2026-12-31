# AI-KIDO commands and the Skill serving each (copilot-cowork)

Generated from `distribution/bundles.json`. The user asks in plain words; the Skill below is used.

| AI-KIDO command | Skill | Purpose |
|---|---|---|
| aikido-core-agent-config | aikido-tasks | Show, save or clear the connection used to reach a remote Tatami Core Agent. Do NOT use for launching tasks or storing tokens in files; tokens stay in environment variables. |
| aikido-create-workflow | aikido-workflow | Create and register an immutable declarative AI-KIDO workflow version. Do NOT use for workflow/2 drafts edited by hand; use /workflow-new. |
| aikido-delete-task | aikido-tasks | Permanently delete a finished, cancelled or archived private task. Do NOT use for running or waiting tasks (stop them first) or editing card files. |
| aikido-deps-check | aikido-deps | Report outdated or nonexistent dependency versions in any project. Do NOT use for editing manifests or installing updates; the check only reports. |
| aikido-import-plan | aikido-task-store | Import an existing AI-KIDO analysis or code-search plan into the private Task Store without changing its source. Do NOT use for free-form notes or creating a new plan from scratch. |
| aikido-integrate | aikido-integration | Integrate task branches into the project, cleanly and in the right order, resolving conflicts through explicit choices. Do NOT use for pushing or for branches that are not task branches. |
| aikido-launch-task | aikido-tasks | Launch an explicitly requested private task with the agents of the current CLI, or on the Core Agent when present. Do NOT use for creating a plan, scheduling for later or resuming a waiting task. |
| aikido-plan-task | aikido-projet | Create and instantiate a private task plan against a versioned workflow. Do NOT use for launching, scheduling or importing an existing analysis or search plan. |
| aikido-resume-task | aikido-tasks | Resume a waiting task with a revision-checked state change. Do NOT use for starting a new task, retrying unknown effects blindly or bypassing a rejection acknowledgement. |
| aikido-schedule-task | aikido-tasks | Schedule an explicitly requested private task through a verified authenticated Core host action. Do NOT use for immediate launches or recurring cloud schedules outside the Task Store. |
| aikido-show-tasks | aikido-tasks | List or inspect private task cards without mutating their state. Do NOT use for changing a card state; use the task commands that mutate. |
| aikido-show-workflow | aikido-workflow | List or inspect immutable AI-KIDO workflow snapshots. Do NOT use for editing or publishing a workflow; use /workflow-edit or /workflow-publish. |
| aikido-stop-task | aikido-tasks | Stop a running private task, on the Core Agent when it runs there. Do NOT use for deleting a task or undoing work already done. |
| aikido-sync-tasks | aikido-tasks | Move waiting local cards to the Core Agent. Do NOT use for launching work or syncing running cards. |
| analyse-aikido | aikido-projet | Audit an AI-KIDO Memory Bank for structural, navigational, RACI and consistency issues and propose corrections. Do NOT use for source-code truth checks or project analysis. |
| analyse-project | aikido-projet | Analyze selected project code, documentation and configuration to enrich AI-KIDO Truth Tables. Do NOT use for a Memory Bank compliance audit or documentation-only truth check. |
| check-truth | aikido-projet | Check scoped Memory Bank documentation against its sources, report drift and optionally remediate approved findings. Do NOT use for a general AI-KIDO compliance audit or an update migration. |
| clean-index | aikido-structure | Remove orphaned entries from the V3.1 structure index or rebuild it. Do NOT use to delete project files or assert full index consistency. |
| compile-agent-from-use | aikido-createur | Compile a versioned specialized agent from an existing agent, command, use case or manual configuration. Do NOT use to optimize an existing command or create a standalone persona. |
| create-analyse-plan | aikido-analyse | Create a project analysis plan interactively for /analyse-project. Do NOT use to validate a plan or create private task tracking. |
| create-command | aikido-createur | Create an AI-KIDO command interactively, with duplicate detection and relevant Memory Bank references. Do NOT use to optimize an existing command or create a persona. |
| create-persona | aikido-createur | Create an AI-KIDO expert persona or technical agent interactively. Do NOT use to compile an agent from an existing use case. |
| create-search-plan | aikido-search | Create a technology-specific code search plan interactively. Do NOT use to validate an existing plan or start private task tracking. |
| create-skill | aikido-createur | Create an AI-KIDO skill skeleton interactively, optionally packaging an existing command. Do NOT use to install an external skill or create an agent. |
| download-site | aikido-web | Downloads a website and converts its content to Markdown Do NOT use for searching the Web or downloading outside the requested prefix. |
| init-aikido | aikido-projet | Initialize or enrich a project's AI-KIDO Memory Bank in STANDARD or LIGHT mode. Do NOT use for upgrades, a full project audit or persona creation. |
| init-glossaire | aikido-projet | Create or update a domain-organized project business glossary from cited sources. Do NOT use for a general AI-KIDO glossary or RACI initialization. |
| init-raci-aikido | aikido-projet | Initialize a team RACI and role-based Memory Bank organization in STANDARD or LIGHT mode. Do NOT use for document classification or ordinary content creation. |
| learn | aikido-projet | Learn scoped, evidence-based behavioral rules from the current context with explicit user approval. Do NOT use for code/documentation drift audits, project analysis or agent creation. |
| list-command | aikido-createur | List AI-KIDO commands and descriptions from the project's command catalog. Do NOT use to create, modify or execute commands. |
| maj-aikido | aikido-maj | Update or synchronize AI-KIDO with reviewed sources and approved plans. Do NOT use to initialize a new project. |
| optimize-command-with-aikido-agents | aikido-optimize | Analyze AI-KIDO commands and propose behavior-preserving agent, Kimono and RTK substitutions. Do NOT use for bulk replacements or to change a command's behavior. |
| reindex-projet | aikido-structure | Rebuild the current project's complete structure index. Do NOT use for subtree-only indexing or to claim structural validation. |
| show-plan | aikido-projet | List or inspect private AI-KIDO task plans and their pinned workflows. Do NOT use to create a plan or list task cards. |
| validate-analyse-plan | aikido-analyse | Validate an analysis plan's structure and report limitations. Do NOT use to create plans or private task tracking. |
| validate-search-plan | aikido-search | Validate a code search plan's structure and report limitations. Do NOT use to create plans or private task tracking. |
| workflow-edit | aikido-workflow | Change a workflow/2 from a request, a diagram edit or a JSON edit, through a validated diff. Do NOT use for creating a new workflow or publishing it. |
| workflow-new | aikido-workflow | Create a workflow/2 draft, check it and save it as a new workflow. Do NOT use for changing an existing workflow; use /workflow-edit. |
| workflow-publish | aikido-workflow | Publish a tested workflow/2 version to the project's Core Agent, after confirmation. Do NOT use for untested drafts or replacing an already published version. |
| workflow-score | aikido-workflow | Report the automated share of a workflow/2: states, hooks and card. Do NOT use for cost estimates or behavioural tests; use /workflow-test. |
| workflow-test | aikido-workflow | Simulate a workflow/2 with stub agents and report coverage, branches and loop bounds. Do NOT use for publishing or scoring the automated share. |

Not delivered here:

- aikido-review: Not converted: the host's native code review covers an evidence-based diff review (D10).
- check-claude: Claude Code only.
- check-cli: No CLI registration in this host.
- skill-manage: Replaced by the host's own skills mechanism.

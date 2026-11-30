# Update routes by release

This index maps release targets to supported update routes. A hard-point
format version such as `1.3.1-LLM` is not, by itself, evidence of an installed
release. Read installed lock or VERSION metadata first; if neither identifies
the release, report the uncertainty and inspect the installation rather than
guessing a historical migration.

| Target release | Route |
|---|---|
| 1.6.0 | A project that still has `prompts/`: move it first with [`migrate-aikido-dir.mjs`](../scripts/migrate-aikido-dir.mjs) (`--dry-run`, review, then apply); `aikido update` does it. Then as for 1.5.5. A `roo-code-legacy` installation updates with the `zoo-code` package. |
| 1.5.5 | Managed installations: preview the packaged Node update planner. Existing legacy installations without a lock: preview the package planner with `--migrate`, review the adoption plan, then perform a separately reviewed update if needed. |

Use the package whose manifest matches the target release. Review its source,
scope, conflicts, backup and exact plan ID; apply only after authorization.
The migration planner requires an existing project hard point and no lock.
Adoption preserves local content; it is not proof that an update occurred.

The historical 1.3.x version plans were removed in 1.6.0. A target not listed
here has no approved route in this index: stop, report it and obtain a reviewed migration
plan. Never skip to ending plans merely because a version plan is absent.

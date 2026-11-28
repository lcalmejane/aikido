# Update routes by release

This index maps release targets to supported update routes. A hard-point
format version such as `1.3.1-LLM` is not, by itself, evidence of an installed
release. Read installed lock or VERSION metadata first; if neither identifies
the release, report the uncertainty and inspect the installation rather than
guessing a historical migration.

| Target release | Route |
|---|---|
| 1.5.5 | Managed installations: preview the packaged Node update planner. Existing legacy installations without a lock: preview the package planner with `--migrate`, review the adoption plan, then perform a separately reviewed update if needed. |

Use the package whose manifest matches the target release. Review its source,
scope, conflicts, backup and exact plan ID; apply only after authorization.
The migration planner requires an existing project hard point and no lock.
Adoption preserves local content; it is not proof that an update occurred.

The files `plan-V1.3.0.0.md` and `plan-V1.3.1.0.md` are blocked historical
references, not current release routes. A target not listed here has no
approved route in this index: stop, report it and obtain a reviewed migration
plan. Never skip to ending plans merely because a version plan is absent.

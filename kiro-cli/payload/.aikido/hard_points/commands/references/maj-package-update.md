# Package update path

For a validated package, do not run `plan-beginning`, release migration plans,
or `plan-ending-0` through `plan-ending-8`: they operate on repository
checkouts. Resolve the package root from the verified host context or the
explicitly selected package, never from the project directory.

Start Node through a direct-process action with the absolute package path to
`scripts/update-plan.mjs` and separate argv entries:

- If no `.aikido/lock.json` exists but `.aikido/hard_points/` exists, offer
  `--root <project> --package <package> --migrate`. Review the report and apply
  only after explicit approval of the exact ID, using `--migrate --apply
  --confirm <id>`. Adoption records existing files and source baselines; it
  does not update project knowledge, indexes, lists or instruction files.
  Without an existing method, stop and use the bootstrap flow.
- With a lock, preview `--root <project> --package <package>`. Show decisions,
  warnings, conflicts and confirmation ID. Resolve conflicts before
  replanning. Only after explicit approval, apply the exact reviewed plan with
  `--apply --confirm <id>`.
- Report the exact backup path returned after successful apply. For recovery,
  preview affected paths and overwrites and obtain explicit approval before
  invoking `--root <project> --recover <verified-backup-path>`. Never recover
  from an unverified or failed artifact.
- After successful apply or migration, preview the package's
  `scripts/sync-hosts.mjs --root <project> --dry-run`. Show the plan and run
  without `--dry-run` only after approval. `--sync-hosts` may be included in an
  apply only when its combined effects were previewed and approved. The
  project-side `.aikido/hard_points/system/host-sync/host-sync.mjs` provides
  the same operation from an installed project.

Check each exit status, report conflicts and errors and never claim completion
from a preview. The package and project-method update are separate operations.

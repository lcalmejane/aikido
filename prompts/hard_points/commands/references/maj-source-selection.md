# Update source selection

For `/maj-aikido --update`, ask the user to select Git, local directory,
archive, or a validated host package. Use only actual host actions; if a
required action is unavailable, report it and stop.

- **Git**: use `git@github.com:lcalmejane/aikido.git` and the selected checkout
  under `prompts/spec/aikido-source-git`. List available branches and recent
  version tags, ask for a branch (default `main`) and optional tag. Preview
  clone/fetch/checkout effects and obtain approval before modifying an existing
  checkout; preserve local changes. Use host Git actions, not shell fragments.
- **Local directory**: list scoped candidates under `prompts/spec/aikido-*`,
  ask for one, resolve and verify it under `prompts/spec/`. A downloaded
  release or working copy is user-owned: do not require a checksum, lock, or
  official repository identity. With the update runtime, use `--trust local`,
  show its `warnings` and `versionChange` including downgrades, and apply only
  the confirmed exact plan. Trace the source in the lock.
- **Archive**: list supported `tar.gz`, `tgz`, and `zip` candidates under
  `prompts/spec/`; ask for one and verify it. Use a host archive action to
  extract into a separately selected destination under `prompts/spec/`. Preview
  and approve extraction; refuse entries that escape the destination or
  overwrite existing files. If safe extraction is not supported, stop; do not
  substitute a shell command.
- **Package**: use the host's resolved plugin root as the default when exposed,
  otherwise ask for an extracted package path. Do not infer the path from the
  project or search plugin caches. Verify `package-manifest.json`, `payload/`,
  `templates/` and the runtime, then run `scripts/validate-package.mjs` directly
  with the package root as a separate argument. Require a successful exit,
  valid manifest and a compatible package host. A source checkout, another
  host's package or unverified staging directory is not a package.

For Git, local and archive legacy sources, check the source hard points
`prompts/hard_points/ai-kido.md` and `ai-kido-light.md` and the root
`AGENTS.md` and `CLAUDE.md`; obtain the version from the source hard-point
header. For a package, use the validated manifest's `version`, `host` and
`sourceRevision`; do not require checkout root files. Report missing files,
invalid versions or validation failures and stop.

Carry the verified canonical current project root as SOURCE, the selected
source as TARGET, its type and version in host context. SYNC without `--update`
uses the current project as both SOURCE and TARGET; it does not select or
retrieve an external source.

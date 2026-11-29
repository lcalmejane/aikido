# Demonstration projects

Each baseline suite declares its project in `fixture`:
`{ "default": "<dir>", "cases": { "<case-id>": "<dir>" } }`. The local adapter
and probe resolve the directory from that field; only `ready` suites run.

Most suites use a copy of the shared demo project "Nami" (mono-project,
STANDARD) plus the files their cases need. Shared sets: `cmd-tasks/` (Task
Store cards and plans), `cmd-workflows/` (workflow/2 files), `cmd-method/`
(method registries, plans, glossary sources), `cmd-empty/` (no sources).
`managed-update` is built outside this repository by the probe.

Use a fresh copy for every case, separate from the prompt source; the probe
installs `.aikido/hard_points` from the reference copy. Suite limitations
(no network, Kimono or remote host during the measure) are recorded in each
suite's `draftNotes.limitations`. These files alone are not behavioral results.

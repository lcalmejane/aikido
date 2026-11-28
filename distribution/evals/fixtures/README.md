# Demonstration projects

These synthetic projects support the draft baseline evaluations:

| Evaluation | Project |
| --- | --- |
| `command-check-truth` | `check-truth/` |
| `agent-agent-aikido-explore-bank` | `explore-bank/` |
| `command-analyse-project` | `analyse-project/` |
| `command-init-aikido` | `init-aikido/<case-id>/` |

Use a fresh copy for every case, separate from the prompt source. In
`check-truth/`, `src/absent.mjs` is deliberately missing. In `explore-bank/`,
`Nori` and `nori` are distinct case-sensitive search terms. The analysis project
deliberately lacks deployment and persistence documentation.
The initialization scenarios have separate starting trees for a new project,
an initialized STANDARD project and conflicting knowledge.

The evaluation runner does not yet prepare these copies or bind a host to
them. These files and their draft cases alone are not behavioral results.

#!/usr/bin/env bash
# Create or update the agent:* (issues) and review:* (PRs) labels used by the /flow skill. Safe to re-run.
set -euo pipefail

label() { gh label create "$1" --color "$2" --description "$3" --force; }

label agent:triage     ededed "New: Claude will investigate it"
label agent:needs-info d876e3 "Claude has questions in the issue"
label agent:specced    c5def5 "Investigated; waiting for a human to approve"
label agent:ready      0e8a16 "Human approved: Claude may build it"
label agent:working    fbca04 "Claude is implementing it"
label agent:in-review  1d76db "PR open; waiting for review"

label review:none      c2e0c6 "Only docs or added tests: merge when CI is green"
label review:quick     fef2c0 "Read the summary and skim the diff"
label review:full      e99695 "Fly the preview and read the diff"

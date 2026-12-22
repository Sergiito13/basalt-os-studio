# BasaltOS Studio agent rules

- Read CONTRIBUTING.md, SECURITY.md and docs before editing. Check origin, branch and working tree. Preserve user changes. Stay in this repository and within the approved issue.
- Start from develop on a topic branch. Use Conventional Commits. Never force push, delete protected branches, bypass checks, rename PRs without permission or publish releases.
- Keep TypeScript strict. No any, unchecked assertions, floating promises, swallowed errors or suppressions to make checks pass. Use official VS Code APIs only at boundaries. Keep domain code independent.
- Validate external data and workspace trust. Never expose secrets, private paths or employer data in fixtures, commits, logs or issues.
- Include regression tests for fixes. Update documentation and lockfile alongside changes. Run npm ci, npm run check and npm run test:host. Inspect the diff and VSIX. Report exact failures and untested platforms.
- Require green CI on the current PR head and all branch rules before authorized merge. No hardware, network, widgets or firmware work in BSST-001.

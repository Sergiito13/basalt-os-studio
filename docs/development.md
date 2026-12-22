# Local development

Use Node.js 22.18+ with npm 11.21.3 and Git. From the repository root run `npm ci`. Use `npm run format` to normalize files and `npm run check` for formatting, types, lint, duplication, cycles, Vitest, packaging and audit. Run `npm run test:host` separately with a graphical session.

Build with `npm run build`. Open the root in VS Code and use F5 with the extension launch configuration. No UI is expected. For local package inspection run `npm run package` and review studio.vsix. Do not publish.

The npm version is pinned because npm 10 fails to resolve the current optional peer graph. VSCE 4.1.1 uses a narrowly scoped minimatch 11.0.21 override to avoid the affected versions. Remove the override only after the upstream dependency is fixed, the audit is clear and packaging tests pass.

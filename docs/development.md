# Local development

Use Node.js 22.18+ with npm 11.21.3 and Git. From the repository root run `npm ci`. Use `npm run format` to normalize files and `npm run check` for formatting, types, lint, duplication, cycles, Vitest, packaging and audit. Run `npm run test:host` separately with a graphical session.

Build with `npm run build`. Open the root in VS Code and use F5 with the extension launch configuration. In the Extension Development Host, open a local BasaltOS folder and select the BasaltOS Studio Activity Bar icon. The project list shows recognition status, with a manual refresh button. Choose Configure desktop simulator, Build desktop simulator and Open desktop simulator from the panel or Command Palette. Configure and build require CMake/Ninja and a compatible compiler on PATH. Only explicit commands execute; the built-in VS Code Tasks UI can terminate a Studio task. On Windows the native preview opens in a separate window; Linux/macOS use the console simulator. No hardware commands execute. For local packaging run `npm run package` and inspect studio.vsix. Do not publish.

The npm version is pinned because npm 10 fails to resolve the current optional peer graph. VSCE 4.1.1 uses a narrowly scoped minimatch 11.0.21 override to avoid the affected versions. Remove the override only after the upstream dependency is fixed, the audit is clear and packaging tests pass.

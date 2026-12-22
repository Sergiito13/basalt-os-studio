# Testing

Run `npm test` for Vitest and V8 reports under coverage/. Keep unit and integration cases in test with the .test.ts suffix. Use synthetic fixtures and reusable doubles in test/support. Reproduce each bug before fixing it and retain that regression case.

Run `npm run test:host` to download VS Code 1.100.0 via @vscode/test-electron and check discovery and activation of the compiled entry point. Linux headless runs need xvfb-run -a. Test on Windows, Linux and macOS.

BSST-002 enforces 80% minimum coverage for statements, functions, branches and lines. Tests cover local recognition, unreadable and malformed markers, workspace trust, multi-root views and refresh; the real host verifies activation, refresh and project recognition. Do not add trivial cases to meet coverage.

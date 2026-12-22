# Testing

Run `npm test` for Vitest and V8 reports under coverage/. Keep unit and integration cases in test with the .test.ts suffix. Use synthetic fixtures and reusable doubles in test/support. Reproduce each bug before fixing it and retain that regression case.

Run `npm run test:host` to download VS Code 1.100.0 via @vscode/test-electron and check discovery and activation of the compiled entry point. Linux headless runs need xvfb-run -a. Test on Windows, Linux and macOS.

The empty entry point cannot establish meaningful product coverage. Once functional paths exist, enforce an initial 80% target for statements, functions, branches and lines. Do not add trivial cases to meet it.

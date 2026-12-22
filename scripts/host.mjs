import { resolve } from 'node:path';

import { runTests } from '@vscode/test-electron';
await runTests({
  version: '1.100.0',
  extensionDevelopmentPath: resolve('.'),
  extensionTestsPath: resolve('test/host.cjs'),
  launchArgs: [
    '--disable-extensions',
    '--skip-welcome',
    '--skip-release-notes',
  ],
});

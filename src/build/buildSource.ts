import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execute = promisify(execFile);
export interface BuildSource {
  commit: string;
  clean: boolean;
}

export async function observeSource(
  cwd: string,
): Promise<BuildSource | undefined> {
  try {
    const git = async (args: string[]) =>
      (
        await execute(
          'git',
          ['-c', 'core.fsmonitor=false', '-C', cwd, ...args],
          {
            timeout: 5000,
            maxBuffer: 128 * 1024,
            windowsHide: true,
            env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
          },
        )
      ).stdout.trim();
    const commit = await git(['rev-parse', '--verify', 'HEAD']);
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) return undefined;
    const clean =
      (await git(['status', '--porcelain', '--untracked-files=normal'])) === '';
    return { commit, clean };
  } catch {
    return undefined;
  }
}

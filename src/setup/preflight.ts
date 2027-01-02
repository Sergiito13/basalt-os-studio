import type { FirmwareEntry } from '../build/firmwareArchive';
import type { HistoryEntry } from '../build/firmwareHistory';
import type { FirmwareProfile } from '../core/buildTypes';
import { planSimulator } from '../simulator/desktopSimulator';
import { fixedPathStatus } from '../workspace/fixedPaths';
import { type Artifact, readArtifact } from './artifact';
import { inspectTools, type ToolCheck } from './toolInventory';

export interface Preflight {
  project: string;
  profile: FirmwareProfile;
  workflow: boolean;
  tools: ToolCheck[];
  artifact: Artifact;
  savedFirmware?: { entry: FirmwareEntry; complete: boolean };
  latest?: HistoryEntry;
  serial: string;
}

export async function preflight(
  root: string,
  project: string,
  profile: FirmwareProfile,
  platform: string,
  path: string,
  latest: HistoryEntry | undefined,
  serial: string,
): Promise<Preflight | undefined> {
  const plan = await planSimulator(root, platform, 'configure');
  if (plan.kind !== 'ready') return undefined;
  const [script, firmware] = await Promise.all([
    fixedPathStatus(plan.cwd, ['tools', 'check-cardputer.sh']),
    fixedPathStatus(plan.cwd, ['firmware', 'cardputer-adv', 'CMakeLists.txt']),
  ]);
  const [tools, artifact] = await Promise.all([
    inspectTools(platform, path, plan.cwd),
    readArtifact(plan.cwd),
  ]);
  return {
    project,
    profile,
    workflow: script === 'present' && firmware === 'present',
    tools,
    artifact,
    ...(latest ? { latest } : {}),
    serial,
  };
}

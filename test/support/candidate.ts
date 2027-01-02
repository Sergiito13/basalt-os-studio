import { createHash } from 'node:crypto';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { sha256 } from '../../src/setup/artifact';
import { image } from './firmware';
import { sdkPin557 } from './sdk';

export const candidateCommit = 'a'.repeat(40);
function partitionBytes(): Buffer {
  const partition = Buffer.alloc(0xc00, 0xff);
  const rows = [
    [1, 2, 0x9000, 0x6000, 'nvs'],
    [1, 1, 0xf000, 0x1000, 'phy_init'],
    [0, 0, 0x10000, 0x280000, 'factory'],
  ] as const;
  for (const [index, [type, subtype, offset, size, label]] of rows.entries()) {
    const pos = index * 32;
    partition.fill(0, pos, pos + 32);
    partition.writeUInt16LE(0x50aa, pos);
    partition[pos + 2] = type;
    partition[pos + 3] = subtype;
    partition.writeUInt32LE(offset, pos + 4);
    partition.writeUInt32LE(size, pos + 8);
    partition.write(label, pos + 12);
  }
  partition.writeUInt16LE(0xebeb, 96);
  createHash('md5')
    .update(partition.subarray(0, 96))
    .digest()
    .copy(partition, 112);
  return partition;
}
export async function candidateFixture(folder: string) {
  await mkdir(folder, { recursive: true });
  const parts = [
    image('synthetic-not-flashable', 'bootloader'),
    partitionBytes(),
    image('synthetic-not-flashable'),
  ];
  const names = ['bootloader.bin', 'partition-table.bin', 'application.bin'];
  const addresses = [0, 0x8000, 0x10000];
  const files = parts.map((bytes, index) => ({
    name: names[index]!,
    address: addresses[index]!,
    bytes: bytes.length,
    sha256: sha256(bytes),
  }));
  const manifest = {
    schemaVersion: 1,
    commit: candidateCommit,
    variant: 'interactive',
    sdkVersion: sdkPin557.version,
    sdkIndexDigest: sdkPin557.indexDigest,
    sdkLinuxAmd64Digest: sdkPin557.linuxAmd64Digest,
    chip: 'esp32s3',
    flashBytes: 8388608,
    flashMode: 'dio',
    flashFreq: '80m',
    factoryCapacity: 0x280000,
    files,
  };
  await Promise.all(
    parts.map((bytes, index) => writeFile(join(folder, names[index]!), bytes)),
  );
  await writeFile(join(folder, 'manifest.json'), JSON.stringify(manifest));
  await copyFile(
    join(__dirname, 'BMI270-config-LICENSE.txt'),
    join(folder, 'BMI270-config-LICENSE.txt'),
  );
  return { manifest, parts };
}

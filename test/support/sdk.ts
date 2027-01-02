import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const legacyDigest =
  'sha256:b9f2d6ea1c19e0c9f7959bdb74a9e3c775642f9d0f3b841937c5fa3363db892b';
export const sdkPin557 = {
  schemaVersion: 1,
  version: '5.5.7',
  repository: 'espressif/idf',
  indexDigest:
    'sha256:aa17bee083eb2dddc80b9e42303da1b37c2339cec539fcb38ebf32c5c3e5cafe',
  linuxAmd64Digest:
    'sha256:0c586ef0d297a8f38ff30a7e43916173599c185733d1300c32fe4ed3d2078e6b',
};
export const ref557 = `espressif/idf@${sdkPin557.indexDigest}`;
export const platform557 = `espressif/idf@${sdkPin557.linuxAmd64Digest}`;
export const fixtureId = 'sha256:' + 'a'.repeat(64);
export const metadata = (ref: string) => ({
  id: fixtureId,
  os: 'linux',
  architecture: 'amd64',
  repoDigests: [ref],
});
export const fixtureDocker = () => Promise.resolve('docker');
export const pinPath = (root: string) =>
  join(root, 'firmware', 'cardputer-adv', 'sdk-pin.json');
export async function sdkFixture(
  root: string,
  version: '5.5.4' | '5.5.7' = '5.5.7',
): Promise<void> {
  const main = join(root, 'firmware', 'cardputer-adv', 'main');
  await mkdir(main, { recursive: true });
  await writeFile(
    join(main, 'main.cpp'),
    `static_assert(ESP_IDF_VERSION == ESP_IDF_VERSION_VAL(5, 5, ${version.at(-1)}), "Use ESP-IDF ${version}");\n`,
  );
  if (version === '5.5.4') {
    const ci = join(root, '.github', 'workflows');
    await mkdir(ci, { recursive: true });
    await writeFile(
      join(ci, 'cardputer-adv.yml'),
      `  image="espressif/idf@${legacyDigest}"\n  docker pull "$image"\n  docker run --rm --pull=never --network none \\\n`,
    );
  } else await writeFile(pinPath(root), JSON.stringify(sdkPin557));
}

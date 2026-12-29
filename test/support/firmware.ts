import { createHash } from 'node:crypto';

/** Minimal ESP32-S3 application image with synthetic IDF app descriptor. */
export function image(
  version = 'synthetic-1',
  project = 'basalt_cardputer_adv',
): Buffer {
  const bytes = Buffer.alloc(304);
  bytes[0] = 0xe9;
  bytes[1] = 1;
  bytes.writeUInt16LE(9, 12);
  bytes[23] = 1;
  bytes.writeUInt32LE(256, 28);
  bytes.writeUInt32LE(0xabcd5432, 32);
  bytes.write(version, 48, 31, 'ascii');
  bytes.write(project, 80, 31, 'ascii');
  let checksum = 0xef;
  for (const byte of bytes.subarray(32, 288)) checksum ^= byte;
  bytes[303] = checksum;
  return Buffer.concat([bytes, createHash('sha256').update(bytes).digest()]);
}

export function budget(bytes: Buffer) {
  return {
    image: bytes.length,
    capacity: 65536,
    remaining: 65536 - bytes.length,
    minimum: 32768,
  };
}

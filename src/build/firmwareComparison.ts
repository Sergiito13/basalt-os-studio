import type { FirmwareEntry } from './firmwareArchive';

export type FirmwareComparison = {
  bytesDelta: number;
  sameHash: boolean;
  reserveDelta?: number;
};

export function compareFirmware(
  a: FirmwareEntry,
  b: FirmwareEntry,
): FirmwareComparison | undefined {
  if (a.id === b.id || a.checkout !== b.checkout || a.profile !== b.profile)
    return undefined;
  const comparable =
    a.firmware && b.firmware && a.firmware.capacity === b.firmware.capacity;
  return {
    bytesDelta: b.bytes - a.bytes,
    sameHash: a.sha256 === b.sha256,
    ...(comparable && a.firmware && b.firmware
      ? { reserveDelta: b.firmware.remaining - a.firmware.remaining }
      : {}),
  };
}

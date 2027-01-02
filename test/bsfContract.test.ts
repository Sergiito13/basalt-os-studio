import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { sha256 } from '../src/setup/artifact';
import {
  frameBytes,
  FrameReader,
  isKey,
  previewAction,
} from '../src/simulator/bridgeProtocol';
import { diagnosticBytes, eventNames } from '../src/simulator/diagnostics';
type Contract = {
  frameHeaderBytes: number;
  pixelBytes: number;
  diagnosticsBytes: number;
  baseRequestRanges: number[][];
  modes: {
    version: number;
    frameBytes: number;
    requestRange: [number, number] | null;
    eventMax: number | null;
  }[];
};
const raw = readFileSync('protocol/bsf-contract.json');
const fixture = JSON.parse(raw.toString('utf8')) as Contract;
it('decodes all seven exact native contract frames and verifies the shared fixture hash', () => {
  expect(sha256(raw)).toBe(
    '4d94baca5708095e2f843478a18ae28786d7c8d3980b2e7122f2793ce8c7f85d',
  );
  expect(frameBytes).toBe(fixture.pixelBytes);
  expect(diagnosticBytes).toBe(fixture.diagnosticsBytes);
  expect(eventNames.length - 1).toBe(38);
  for (const mode of fixture.modes) {
    const bytes = Buffer.alloc(mode.frameBytes);
    Buffer.from([66, 83, 70, 48 + mode.version, 240, 0, 135, 0]).copy(bytes);
    const trailer =
      fixture.frameHeaderBytes + fixture.pixelBytes + fixture.diagnosticsBytes;
    // Valid synthetic inactive energy / unavailable storage snapshots, not board measurements.
    if (mode.version === 4) {
      bytes[trailer] = 2;
    }
    if (mode.version === 5) {
      bytes[trailer] = 2;
    }
    const reader = new FrameReader();
    expect(
      reader.push(bytes.subarray(0, fixture.frameHeaderBytes)),
    ).toBeUndefined();
    expect(reader.push(bytes.subarray(fixture.frameHeaderBytes))).toHaveLength(
      86400,
    );
  }
});
it('matches key/request ranges, excluding transport-only poll 1', () => {
  for (let code = 0; code <= 255; code++) {
    const legal =
      fixture.baseRequestRanges.some(([a, b]) => code >= a! && code <= b!) &&
      code !== 1;
    expect(isKey(code)).toBe(legal);
    for (const [type, version] of [
      ['diagnostic', 2],
      ['energy', 4],
      ['storage', 5],
    ] as const) {
      const range = fixture.modes.find(
        (mode) => mode.version === version,
      )?.requestRange;
      expect(Boolean(previewAction({ type, code }))).toBe(
        Boolean(range && code >= range[0] && code <= range[1]),
      );
    }
  }
});

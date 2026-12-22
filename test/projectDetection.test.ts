import { describe, expect, it, vi } from 'vitest';

import {
  detectProject,
  type MarkerRead,
} from '../src/workspace/projectDetection';

const cmake = {
  kind: 'text',
  text: 'cmake_minimum_required(VERSION 3.21)\nproject(BasaltOS VERSION 0.0.1 LANGUAGES CXX)',
} as const;
const presets = {
  kind: 'text',
  text: '{"configurePresets":[{"name":"desktop-debug"}]}',
} as const;
const cases: {
  name: string;
  first: MarkerRead;
  second: MarkerRead;
  expected: string;
}[] = [
  {
    name: 'actual project markers',
    first: cmake,
    second: presets,
    expected: 'recognized',
  },
  {
    name: 'missing project',
    first: { kind: 'missing' },
    second: presets,
    expected: 'notBasalt',
  },
  {
    name: 'unreadable project',
    first: { kind: 'unavailable' },
    second: presets,
    expected: 'unavailable',
  },
  {
    name: 'unrelated project',
    first: { kind: 'text', text: 'project(Other)' },
    second: presets,
    expected: 'notBasalt',
  },
  {
    name: 'commented project',
    first: { kind: 'text', text: '# project(BasaltOS)' },
    second: presets,
    expected: 'notBasalt',
  },
  {
    name: 'missing presets',
    first: cmake,
    second: { kind: 'missing' },
    expected: 'notBasalt',
  },
  {
    name: 'unreadable presets',
    first: cmake,
    second: { kind: 'unavailable' },
    expected: 'unavailable',
  },
  {
    name: 'malformed JSON',
    first: cmake,
    second: { kind: 'text', text: '{' },
    expected: 'unavailable',
  },
  {
    name: 'non-object JSON',
    first: cmake,
    second: { kind: 'text', text: 'null' },
    expected: 'notBasalt',
  },
  {
    name: 'no configure presets',
    first: cmake,
    second: { kind: 'text', text: '{}' },
    expected: 'notBasalt',
  },
  {
    name: 'wrong preset',
    first: cmake,
    second: {
      kind: 'text',
      text: '{"configurePresets":[null,{"name":"other"}]}',
    },
    expected: 'notBasalt',
  },
];
describe('project recognition', () => {
  it.each(cases)('$name', async ({ first, second, expected }) => {
    const read = vi
      .fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);
    expect(await detectProject(read)).toBe(expected);
    expect(read).toHaveBeenNthCalledWith(1, 'CMakeLists.txt');
    if (first === cmake)
      expect(read).toHaveBeenNthCalledWith(2, 'CMakePresets.json');
    else expect(read).toHaveBeenCalledTimes(1);
  });
});

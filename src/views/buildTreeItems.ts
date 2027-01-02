import * as vscode from 'vscode';

import { compareHistory, type HistoryEntry } from '../build/firmwareHistory';
import {
  type BuildRecord,
  isFirmwareProfile,
  operationLabel,
} from '../core/buildTypes';
import { studioIds } from '../core/studioIds';

function item(
  label: string,
  icon: string,
  command?: string,
  description?: string,
): vscode.TreeItem {
  const tree = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
  tree.iconPath = new vscode.ThemeIcon(icon);
  if (command) tree.command = { command, title: label };
  if (description) tree.description = description;
  return tree;
}

function resultItems(record: BuildRecord): vscode.TreeItem[] {
  const icons = {
    running: 'sync',
    passed: 'pass',
    failed: 'error',
    cancelled: 'circle-slash',
    unavailable: 'warning',
  };
  const names = {
    running: 'Running',
    passed: 'Passed',
    failed: 'Failed',
    cancelled: 'Cancelled / no process result',
    unavailable: 'Unavailable',
  };
  const label = record.name + ' - ' + operationLabel(record.operation);
  const state =
    names[record.status] +
    (record.exitCode === undefined ? '' : ' (exit ' + record.exitCode + ')');
  const first = item(label, icons[record.status], undefined, state);
  first.tooltip =
    record.reason ??
    label + ': ' + state + '; see task terminal for full output.';
  const rows = [first];
  if (record.archive)
    rows.push(
      item(
        'Firmware archive: ' + record.archive,
        'archive',
        undefined,
        'Separate from process exit; application integrity only.',
      ),
    );
  if (record.reason) rows.push(item(record.reason, 'info'));
  return [...rows, ...measurementRows(record)];
}

function diramRows(record: BuildRecord): vscode.TreeItem[] {
  const rows: vscode.TreeItem[] = [];
  if (
    isFirmwareProfile(record.operation) &&
    ['passed', 'failed'].includes(record.status)
  ) {
    rows.push(
      record.diram
        ? item(
            'Linked DIRAM: ' +
              record.diram.used +
              ' / ' +
              record.diram.capacity +
              ' B',
            'dashboard',
            undefined,
            'remaining ' + record.diram.remaining + ' B (linker)',
          )
        : item('Linked DIRAM unavailable', 'info'),
    );
  }
  return rows;
}
function measurementRows(record: BuildRecord): vscode.TreeItem[] {
  const rows: vscode.TreeItem[] = [];
  if (record.firmware) {
    const { image, capacity, remaining, minimum } = record.firmware;
    rows.push(
      item('App image: ' + image + ' / ' + capacity + ' B', 'file-binary'),
    );
    rows.push(
      item(
        'Flash reserve: ' + remaining + ' B',
        'dashboard',
        undefined,
        'minimum ' + minimum + ' B',
      ),
    );
  }
  rows.push(...diramRows(record));
  if (record.tests) {
    const { tests, failed, skipped, disabled } = record.tests;
    rows.push(
      item(
        'CTest: ' + tests + ' tests',
        'beaker',
        undefined,
        failed + ' failed, ' + skipped + ' skipped, ' + disabled + ' disabled',
      ),
    );
  }
  if (
    (record.status === 'passed' || record.status === 'failed') &&
    record.operation !== 'hostBuild' &&
    !record.firmware &&
    !record.tests
  )
    rows.push(
      item('Measurement unavailable', 'info', undefined, 'See task terminal'),
    );
  return rows;
}

export interface NamedHistory {
  name: string;
  profile: string;
  entries: readonly HistoryEntry[];
}
function summary(entry: HistoryEntry): string {
  const flash = entry.firmware
    ? 'Flash ' +
      entry.firmware.image +
      ' / ' +
      entry.firmware.capacity +
      ' B, free ' +
      entry.firmware.remaining +
      ' B'
    : 'Flash unavailable/invalid';
  const diram = entry.diram
    ? 'DIRAM ' +
      entry.diram.used +
      ' / ' +
      entry.diram.capacity +
      ' B, free ' +
      entry.diram.remaining +
      ' B'
    : 'DIRAM unavailable/invalid';
  return flash + ' · ' + diram;
}
function comparisonRows(entries: readonly HistoryEntry[]): vscode.TreeItem[] {
  const change = compareHistory(entries);
  if (!change) return [item('No comparable successful builds', 'info')];
  const signed = (n: number) => (n > 0 ? '+' + n : String(n));
  const flash = change.flash
    ? 'Flash Δ used ' +
      signed(change.flash.image) +
      ' B, free ' +
      signed(change.flash.remaining) +
      ' B'
    : 'Flash capacity changed; no delta';
  const diram = change.diram
    ? 'DIRAM Δ used ' +
      signed(change.diram.used) +
      ' B, free ' +
      signed(change.diram.remaining) +
      ' B'
    : 'DIRAM unavailable or capacity changed; no delta';
  return [
    item(flash, 'dashboard'),
    item(diram, 'dashboard'),
    item(
      'Compared ' +
        new Date(change.newest.time).toISOString() +
        ' vs ' +
        new Date(change.previous.time).toISOString(),
      'info',
    ),
  ];
}
function historyRows(groups: readonly NamedHistory[]): vscode.TreeItem[] {
  return groups
    .filter((group) => group.entries.length > 0)
    .flatMap((group) => [
      item(group.name + ' · ' + group.profile + ' history', 'history'),
      ...group.entries.map((entry) =>
        item(
          new Date(entry.time).toISOString() + ' · ' + entry.status,
          'history',
          undefined,
          summary(entry),
        ),
      ),
      ...comparisonRows(group.entries),
    ]);
}
export function buildTreeItems(
  records: readonly BuildRecord[],
  history: readonly NamedHistory[] = [],
): vscode.TreeItem[] {
  const actions = [
    item('Configure/build ADV firmware', 'gear', studioIds.buildFirmware),
    item('Cancel firmware build', 'debug-stop', studioIds.cancelFirmware),
    item(
      'Select and verify saved firmware',
      'archive',
      studioIds.selectFirmware,
    ),
    item('Compare saved firmware', 'diff', studioIds.compareFirmware),
    item(
      'ESP-IDF configuration inspector',
      'settings-gear',
      studioIds.espIdfInspector,
    ),
    item('Memory and partitions', 'dashboard', studioIds.memoryAnalyzer),
    item('Recovery packages', 'archive', studioIds.recoveryPackage),
    item(
      'Export verified recovery package',
      'export',
      studioIds.exportRecoveryPackage,
    ),
    item('Delete saved firmware', 'trash', studioIds.deleteFirmware),
    item('Clear firmware history', 'trash', studioIds.clearFirmwareHistory),
    item('Build host targets', 'tools', studioIds.buildHost),
    item('Run host tests', 'beaker', studioIds.runHostTests),
  ];
  return [
    ...actions,
    ...(records.length
      ? records.flatMap(resultItems)
      : [item('No build or test run yet', 'info')]),
    ...historyRows(history),
  ];
}

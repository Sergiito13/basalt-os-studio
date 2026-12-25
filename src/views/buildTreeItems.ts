import * as vscode from 'vscode';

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

export function buildTreeItems(
  records: readonly BuildRecord[],
): vscode.TreeItem[] {
  const actions = [
    item('Configure/build ADV firmware', 'gear', studioIds.buildFirmware),
    item('Cancel firmware build', 'debug-stop', studioIds.cancelFirmware),
    item('Build host targets', 'tools', studioIds.buildHost),
    item('Run host tests', 'beaker', studioIds.runHostTests),
  ];
  return [
    ...actions,
    ...(records.length
      ? records.flatMap(resultItems)
      : [item('No build or test run yet', 'info')]),
  ];
}

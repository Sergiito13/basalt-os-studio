import * as vscode from 'vscode';

import type { BuildRecord } from '../core/buildTypes';
import { studioIds } from '../core/studioIds';
import type { ProjectStatus } from '../workspace/projectDetection';
import { buildTreeItems, type NamedHistory } from './buildTreeItems';

const descriptions: Record<ProjectStatus, string> = {
  recognized: 'BasaltOS project',
  notBasalt: 'Not a BasaltOS project',
  unavailable: 'Project markers unavailable',
  unsupported: 'Local folders only',
};
const icons: Record<ProjectStatus, string> = {
  recognized: 'folder-library',
  notBasalt: 'folder',
  unavailable: 'warning',
  unsupported: 'info',
};

function entry(label: string, icon: string, command?: string): vscode.TreeItem {
  const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
  item.iconPath = new vscode.ThemeIcon(icon);
  if (command) item.command = { command, title: label };
  return item;
}

function section(id: string, label: string): vscode.TreeItem {
  const item = new vscode.TreeItem(
    label,
    vscode.TreeItemCollapsibleState.Expanded,
  );
  item.id = id;
  return item;
}

export class ProjectTree
  implements vscode.TreeDataProvider<vscode.TreeItem>, vscode.Disposable
{
  private readonly changes = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changes.event;

  constructor(
    private readonly folders: () => readonly vscode.WorkspaceFolder[],
    private readonly detect: (root: string) => Promise<ProjectStatus>,
    private readonly buildRecords: () => readonly BuildRecord[] = () => [],
    private readonly deviceStatus: () => string = () => 'Disconnected',
    private readonly history: () => readonly NamedHistory[] = () => [],
  ) {}

  refresh(): void {
    this.changes.fire();
  }

  dispose(): void {
    this.changes.dispose();
  }

  getTreeItem(item: vscode.TreeItem): vscode.TreeItem {
    return item;
  }

  async getChildren(element?: vscode.TreeItem): Promise<vscode.TreeItem[]> {
    if (!element)
      return this.folders().length
        ? [
            section('studio-project', 'PROJECT'),
            section('studio-simulator', 'SIMULATOR'),
            section('studio-firmware', 'FIRMWARE'),
            section('studio-device', 'DEVICE'),
          ]
        : [];
    switch (element.id) {
      case 'studio-project':
        return this.projectItems();
      case 'studio-simulator':
        return [
          entry('Configure', 'tools', studioIds.configureSimulator),
          entry('Build', 'gear', studioIds.buildSimulator),
          entry('Build embedded simulator', 'gear', studioIds.buildBridge),
          entry(
            'Open embedded simulator',
            'preview',
            studioIds.previewSimulator,
          ),
          entry('Open native simulator', 'play', studioIds.launchSimulator),
        ];
      case 'studio-firmware':
        return buildTreeItems(this.buildRecords(), this.history());
      case 'studio-device':
        return [
          entry('First connection setup', 'checklist', studioIds.setupWizard),
          entry('Physical validation lab', 'beaker', studioIds.physicalLab),
          entry('Diagnostic report', 'file-text', studioIds.diagnosticReport),
          entry('Cardputer ADV pin map', 'circuit-board', studioIds.advPinMap),
          entry('Open live metrics', 'dashboard', studioIds.liveMetrics),
          entry('Open metrics demo', 'beaker', studioIds.demoMetrics),
          entry('Export metrics session', 'save', studioIds.exportMetrics),
          entry('USB serial: ' + this.deviceStatus(), 'info'),
          entry('Open serial analyzer', 'output', studioIds.openSerialAnalyzer),
          entry(
            'Connect USB serial (read-only)',
            'plug',
            studioIds.connectSerial,
          ),
          entry(
            'Disconnect USB serial',
            'debug-disconnect',
            studioIds.disconnectSerial,
          ),
        ];
      default:
        return [];
    }
  }

  private async projectItems(): Promise<vscode.TreeItem[]> {
    return Promise.all(
      this.folders().map(async (folder) => {
        const status =
          folder.uri.scheme === 'file'
            ? await this.detect(folder.uri.fsPath)
            : 'unsupported';
        const item = entry(folder.name, icons[status]);
        item.id = folder.uri.toString();
        item.description = descriptions[status];
        return item;
      }),
    );
  }
}

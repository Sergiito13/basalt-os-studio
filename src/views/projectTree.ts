import * as vscode from 'vscode';

import type { ProjectStatus } from '../workspace/projectDetection';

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

export class ProjectTree
  implements vscode.TreeDataProvider<vscode.TreeItem>, vscode.Disposable
{
  private readonly changes = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changes.event;

  constructor(
    private readonly folders: () => readonly vscode.WorkspaceFolder[],
    private readonly detect: (root: string) => Promise<ProjectStatus>,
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
    if (element) return [];
    return Promise.all(
      this.folders().map(async (folder) => {
        const status =
          folder.uri.scheme === 'file'
            ? await this.detect(folder.uri.fsPath)
            : 'unsupported';
        const item = new vscode.TreeItem(
          folder.name,
          vscode.TreeItemCollapsibleState.None,
        );
        item.id = folder.uri.toString();
        item.description = descriptions[status];
        item.iconPath = new vscode.ThemeIcon(icons[status]);
        return item;
      }),
    );
  }
}

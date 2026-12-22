import { vi } from 'vitest';

export function editorApi() {
  const disposable = { dispose: vi.fn() };
  class EventEmitter {
    readonly event = vi.fn();
    readonly fire = vi.fn();
    readonly dispose = vi.fn();
  }
  class TreeItem {
    constructor(
      readonly label: string,
      readonly collapsibleState: number,
    ) {}
  }
  class ThemeIcon {
    constructor(readonly id: string) {}
  }
  function uri(scheme: string, path: string) {
    return { scheme, fsPath: path, toString: () => scheme + ':' + path };
  }
  return {
    EventEmitter,
    TreeItem,
    ThemeIcon,
    TreeItemCollapsibleState: { None: 0 },
    Uri: {
      file: (path: string) => uri('file', path),
      parse: (path: string) => uri('remote', path),
    },
    workspace: {
      get isTrusted() {
        return true;
      },
      get workspaceFolders() {
        return undefined;
      },
      onDidChangeWorkspaceFolders: vi.fn(() => disposable),
    },
    window: { createTreeView: vi.fn(() => disposable) },
    commands: { registerCommand: vi.fn(() => disposable) },
  };
}

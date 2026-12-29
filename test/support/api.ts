import { vi } from 'vitest';

function makePanel() {
  let onDispose: (() => void) | undefined;
  let onMessage: ((message: unknown) => void) | undefined;
  return {
    visible: true,
    webview: {
      html: '',
      cspSource: 'vscode-webview:',
      asWebviewUri: (uri: { toString(): string }) => uri,
      postMessage: vi.fn(() => Promise.resolve(true)),
      onDidReceiveMessage: vi.fn((callback: (message: unknown) => void) => {
        onMessage = callback;
        return { dispose: vi.fn() };
      }),
    },
    onDidChangeViewState: vi.fn(() => ({ dispose: vi.fn() })),
    message: (value: unknown) => onMessage?.(value),
    reveal: vi.fn(),
    onDidDispose: vi.fn((callback: () => void) => {
      onDispose = callback;
      return { dispose: vi.fn() };
    }),
    dispose: vi.fn(() => onDispose?.()),
  };
}

export const createdPanels: ReturnType<typeof makePanel>[] = [];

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
    TreeItemCollapsibleState: { None: 0, Expanded: 2 },
    ViewColumn: { One: 1 },
    Uri: {
      file: (path: string) => uri('file', path),
      parse: (path: string) => uri('remote', path),
    },
    env: { remoteName: undefined },
    workspace: {
      get isTrusted() {
        return true;
      },
      get workspaceFolders() {
        return undefined;
      },
      onDidChangeWorkspaceFolders: vi.fn(() => disposable),
    },
    window: {
      createTreeView: vi.fn(() => disposable),
      createWebviewPanel: vi.fn(() => {
        const panel = makePanel();
        createdPanels.push(panel);
        return panel;
      }),
      showWarningMessage: vi.fn(),
      showErrorMessage: vi.fn(),
      showInformationMessage: vi.fn(),
      showSaveDialog: vi.fn(),
      showQuickPick: vi.fn(),
    },
    ProcessExecution: class {
      constructor(
        readonly process: string,
        readonly args: string[],
        readonly options: unknown,
      ) {}
    },
    Task: class {
      constructor(
        readonly definition: unknown,
        readonly scope: unknown,
        readonly name: string,
        readonly source: string,
        readonly execution: unknown,
      ) {}
    },
    tasks: {
      get taskExecutions() {
        return [];
      },
      executeTask: vi.fn(),
      onDidEndTaskProcess: vi.fn(() => disposable),
      onDidEndTask: vi.fn(() => disposable),
    },
    commands: { registerCommand: vi.fn(() => disposable) },
  };
}

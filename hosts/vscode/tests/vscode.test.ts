import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  folders: [] as Array<{ uri: { fsPath: string; scheme: string; toString(): string }; name: string; index: number }>,
  config: {} as Record<string, unknown>,
  saveUri: null as { fsPath: string; toString(): string } | null,
  written: [] as Array<{ uri: { fsPath: string }; data: Uint8Array }>,
  shown: [] as Array<{ uri: { fsPath: string }; options?: { selection?: { startLine: number }; viewColumn?: number } }>,
  terminals: [] as Array<{
    name: string;
    sent: Array<{ text: string; addNewLine: boolean }>;
    showCount: number;
    sendText: (text: string, addNewLine?: boolean) => void;
    show: (preserveFocus?: boolean) => void;
  }>,
  activeTerminal: undefined as
    | {
        name: string;
        sent: Array<{ text: string; addNewLine: boolean }>;
        showCount: number;
        sendText: (text: string, addNewLine?: boolean) => void;
        show: (preserveFocus?: boolean) => void;
      }
    | undefined,
  executed: [] as Array<{ command: string; args: unknown[] }>,
  failCommands: new Set<string>()
}));

vi.mock('vscode', () => {
  class Range {
    startLine: number;
    startChar: number;
    endLine: number;
    endChar: number;
    constructor(startLine: number, startChar: number, endLine: number, endChar: number) {
      this.startLine = startLine;
      this.startChar = startChar;
      this.endLine = endLine;
      this.endChar = endChar;
    }
  }
  class CodeLens {
    range: Range;
    command?: { title: string; command: string; arguments?: unknown[] };
    constructor(range: Range, command?: { title: string; command: string; arguments?: unknown[] }) {
      this.range = range;
      this.command = command;
    }
  }
  class EventEmitter {
    private listeners = new Set<(value?: unknown) => void>();
    event = (listener: (value?: unknown) => void) => {
      this.listeners.add(listener);
      return { dispose: () => this.listeners.delete(listener) };
    };
    fire(value?: unknown) {
      for (const listener of this.listeners) listener(value);
    }
    dispose() {
      this.listeners.clear();
    }
  }
  const disposable = () => ({ dispose() {} });
  return {
    Range,
    CodeLens,
    EventEmitter,
    ViewColumn: { One: 1, Beside: 2 },
    StatusBarAlignment: { Left: 1, Right: 2 },
    ThemeColor: class ThemeColor {
      constructor(public id: string) {}
    },
    Uri: {
      file: (filePath: string) => ({
        fsPath: filePath,
        scheme: 'file',
        path: filePath,
        toString: () => filePath
      })
    },
    workspace: {
      get workspaceFolders() {
        return state.folders;
      },
      getConfiguration: () => ({
        get: (key: string) => state.config[key]
      }),
      getWorkspaceFolder: (uri: { fsPath: string }) =>
        state.folders.find(
          (folder) => uri.fsPath === folder.uri.fsPath || uri.fsPath.startsWith(`${folder.uri.fsPath}/`)
        ),
      createFileSystemWatcher: () => ({
        onDidChange: () => disposable(),
        onDidCreate: () => disposable(),
        onDidDelete: () => disposable(),
        dispose() {}
      }),
      fs: {
        writeFile: async (uri: { fsPath: string }, data: Uint8Array) => {
          state.written.push({ uri, data });
        },
        readFile: async () => new Uint8Array()
      },
      onDidChangeConfiguration: () => disposable()
    },
    window: {
      activeTextEditor: undefined,
      showTextDocument: async (uri: { fsPath: string }, options?: { selection?: { startLine: number }; viewColumn?: number }) => {
        state.shown.push({ uri, options });
        return {};
      },
      showSaveDialog: async () => state.saveUri,
      get terminals() {
        return state.terminals;
      },
      get activeTerminal() {
        return state.activeTerminal;
      },
      createTerminal: (options?: { name?: string }) => {
        const term = {
          name: options?.name ?? 'terminal',
          sent: [] as Array<{ text: string; addNewLine: boolean }>,
          showCount: 0,
          sendText(text: string, addNewLine?: boolean) {
            this.sent.push({ text, addNewLine: Boolean(addNewLine) });
          },
          show(_preserveFocus?: boolean) {
            this.showCount += 1;
          }
        };
        state.terminals.push(term);
        return term;
      },
      createStatusBarItem: () => ({
        text: '',
        tooltip: '',
        command: '',
        show() {},
        dispose() {}
      }),
      createWebviewPanel: () => ({
        webview: {},
        reveal() {},
        onDidDispose: () => disposable(),
        dispose() {}
      }),
      registerWebviewViewProvider: () => disposable(),
      registerCustomEditorProvider: () => disposable(),
      onDidChangeActiveTextEditor: () => disposable(),
      onDidChangeTextEditorSelection: () => disposable()
    },
    commands: {
      registerCommand: () => disposable(),
      executeCommand: async (command: string, ...args: unknown[]) => {
        state.executed.push({ command, args });
        if (state.failCommands.has(command)) throw new Error(`missing command ${command}`);
      }
    },
    languages: { registerCodeLensProvider: () => disposable() }
  };
});

import * as vscode from 'vscode';
import { GraphManager } from '../src/graphManager.js';
import { handleGraphifyRpc, handleSaveExport } from '../src/rpcHandler.js';
import { renderWebviewHtml } from '../src/webviewHtml.js';
import { GraphCodeLensProvider } from '../src/codeLens.js';

const GRAPH = {
  directed: true,
  nodes: [
    {
      id: 'caller',
      label: 'caller',
      community: 'core',
      file_type: 'code',
      source_file: 'src/caller.ts',
      source_location: 'L2'
    },
    {
      id: 'alpha',
      label: 'alpha',
      community: 'core',
      file_type: 'code',
      source_file: 'src/alpha.ts',
      source_location: 'L10'
    }
  ],
  links: [{ source: 'caller', target: 'alpha', relation: 'calls', confidence: 'EXTRACTED' }]
};

let temp = '';
let manager: GraphManager;

beforeEach(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-vscode-'));
  fs.mkdirSync(path.join(temp, 'graphify-out'), { recursive: true });
  fs.mkdirSync(path.join(temp, 'src'), { recursive: true });
  fs.writeFileSync(path.join(temp, 'graphify-out', 'graph.json'), JSON.stringify(GRAPH), 'utf8');
  fs.writeFileSync(path.join(temp, 'src', 'alpha.ts'), 'export const alpha = 1;\n', 'utf8');
  state.folders = [{ uri: { fsPath: temp, scheme: 'file', toString: () => temp }, name: 'demo', index: 0 }];
  state.config = {
    graphPath: 'graphify-out/graph.json',
    enableCodeLens: true,
    syncCursor: true
  };
  state.saveUri = null;
  state.written = [];
  state.shown = [];
  state.terminals = [];
  state.activeTerminal = undefined;
  state.executed = [];
  state.failCommands = new Set();
  manager = new GraphManager();
});

afterEach(() => {
  manager.dispose();
  fs.rmSync(temp, { recursive: true, force: true });
});

describe('webviewHtml', () => {
  it('rewrites asset urls and injects a strict CSP', () => {
    const extensionPath = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-ui-'));
    const uiDir = path.join(extensionPath, 'dist', 'ui');
    fs.mkdirSync(path.join(uiDir, 'assets'), { recursive: true });
    fs.writeFileSync(
      path.join(uiDir, 'panel.html'),
      '<!doctype html><html><head></head><body><script src="./assets/app.js"></script></body></html>',
      'utf8'
    );
    const html = renderWebviewHtml({
      extensionPath,
      surface: 'panel',
      webview: {
        cspSource: 'https://csp.example',
        asWebviewUri: (uri) => ({ toString: () => `webview:${uri.fsPath}` })
      }
    });
    expect(html).toContain(
      "default-src 'none'; style-src https://csp.example 'unsafe-inline'; script-src https://csp.example; img-src https://csp.example data: blob:; font-src https://csp.example;"
    );
    expect(html).toContain(`webview:${path.join(uiDir, 'assets', 'app.js')}`);
    expect(html).toContain('data-surface="panel"');
    expect(html).not.toContain('src="./assets/app.js"');
    fs.rmSync(extensionPath, { recursive: true, force: true });
  });

  it('falls back to a placeholder document when the UI build is missing', () => {
    const html = renderWebviewHtml({
      extensionPath: path.join(temp, 'missing-extension'),
      surface: 'editor',
      webview: {
        cspSource: 'vscode-webview:',
        asWebviewUri: (uri) => ({ toString: () => uri.fsPath })
      }
    });
    expect(html).toContain('data-surface="editor"');
    expect(html).toContain("script-src vscode-webview:");
    expect(html).toContain('not built yet');
  });
});

describe('rpcHandler', () => {
  it('serves summary, search, subgraph, and macro pages from the workspace graph', async () => {
    const listed = (await handleGraphifyRpc('workspaces.list', {}, { manager })) as Array<{ hasGraph: boolean; id: string }>;
    expect(listed).toHaveLength(1);
    expect(listed[0]?.hasGraph).toBe(true);
    expect(listed[0]?.id).toBe(temp);

    const summary = (await handleGraphifyRpc('graph.summary', { workspaceId: temp }, { manager })) as {
      loaded: boolean;
      stats: { nodes: number };
    };
    expect(summary.loaded).toBe(true);
    expect(summary.stats.nodes).toBe(2);

    const search = (await handleGraphifyRpc('graph.search', { workspaceId: temp, query: 'alpha' }, { manager })) as {
      hits: Array<{ id: string }>;
    };
    expect(search.hits.some((hit) => hit.id === 'alpha')).toBe(true);

    const subgraph = (await handleGraphifyRpc(
      'graph.subgraph',
      { workspaceId: temp, mode: 'blast', nodeId: 'alpha', depth: 1 },
      { manager }
    )) as { nodes: Array<{ id: string }> };
    expect(subgraph.nodes.some((node) => node.id === 'alpha')).toBe(true);

    const detail = (await handleGraphifyRpc('graph.nodeDetail', { workspaceId: temp, id: 'alpha' }, { manager })) as {
      id: string;
    } | null;
    expect(detail?.id).toBe('alpha');

    const prevBin = process.env.GRAPHIFY_BIN;
    process.env.GRAPHIFY_BIN = '/nonexistent/graphify-missing';
    try {
      const syncRes = (await handleGraphifyRpc(
        'graph.sync',
        { workspaceId: temp, mode: 'update' },
        { manager }
      )) as { ok: boolean; error?: string };
      expect(syncRes.ok).toBe(false);
      expect(syncRes.error).toContain('graphify CLI not found');
    } finally {
      if (prevBin === undefined) delete process.env.GRAPHIFY_BIN;
      else process.env.GRAPHIFY_BIN = prevBin;
    }
  });

  it('opens a safe source file and blocks path traversal', async () => {
    const opened = await handleGraphifyRpc(
      'editor.open',
      { workspaceId: temp, sourceFile: 'src/alpha.ts', line: 10 },
      { manager }
    );
    expect(opened).toMatchObject({
      opened: true,
      copiedLocation: 'src/alpha.ts:L10',
      note: 'Opened src/alpha.ts (jump to L10)'
    });
    expect(state.shown).toHaveLength(1);
    expect(state.shown[0]?.uri.fsPath).toBe(path.join(temp, 'src', 'alpha.ts'));
    expect(state.shown[0]?.options?.viewColumn).toBe(vscode.ViewColumn.One);
    expect(state.shown[0]?.options?.selection?.startLine).toBe(9);

    const blocked = await handleGraphifyRpc(
      'editor.open',
      { workspaceId: temp, sourceFile: '../etc/passwd' },
      { manager }
    );
    expect(blocked).toEqual({ opened: false, note: 'Blocked path outside workspace' });
    expect(state.shown).toHaveLength(1);
  });

  it('writes a save-export payload chosen in the save dialog', async () => {
    state.saveUri = { fsPath: path.join(temp, 'export.json'), toString: () => path.join(temp, 'export.json') };
    const saved = await handleSaveExport({
      filename: 'export.json',
      mimeType: 'application/json',
      content: '{"ok":true}',
      encoding: 'utf8'
    });
    expect(saved).toEqual({ saved: true });
    expect(state.written).toHaveLength(1);
    expect(Buffer.from(state.written[0]!.data).toString('utf8')).toBe('{"ok":true}');

    state.saveUri = null;
    const cancelled = await handleGraphifyRpc(
      'save-export',
      { filename: 'skip.json', mimeType: 'application/json', content: '{}', encoding: 'utf8' },
      { manager }
    );
    // Issue #8: a cancelled dialog is reported as cancelled so the UI stays silent.
    expect(cancelled).toEqual({ saved: false, cancelled: true });
  });
});

describe('GraphCodeLensProvider', () => {
  it('renders caller counts that open the blast radius', () => {
    const provider = new GraphCodeLensProvider(manager);
    const document = { uri: vscode.Uri.file(path.join(temp, 'src', 'alpha.ts')) } as vscode.TextDocument;
    const lenses = provider.provideCodeLenses(document);
    expect(lenses).toHaveLength(1);
    expect(lenses[0]?.command?.title).toBe('1 callers • Show blast radius');
    expect(lenses[0]?.command?.command).toBe('graphifyStudio.showBlastRadius');
    expect(lenses[0]?.command?.arguments).toEqual(['alpha']);
  });

  it('returns nothing when code lens is disabled', () => {
    state.config.enableCodeLens = false;
    const provider = new GraphCodeLensProvider(manager);
    const document = { uri: vscode.Uri.file(path.join(temp, 'src', 'alpha.ts')) } as vscode.TextDocument;
    expect(provider.provideCodeLenses(document)).toEqual([]);
  });
});

describe('chat and navigation rpc', () => {
  it('builds context, lists chat targets, sends text, launches an agent, and navigates', async () => {
    const packet = (await handleGraphifyRpc(
      'context.build',
      { workspaceId: temp, kind: 'node', nodeId: 'alpha' },
      { manager }
    )) as { markdown: string; nodeCount: number };
    expect(packet.markdown).toContain('alpha');
    expect(packet.nodeCount).toBeGreaterThan(0);

    const shell = vscode.window.createTerminal({ name: 'zsh' });
    const targets = (await handleGraphifyRpc('chat.targets', {}, { manager })) as Array<{
      id: string;
      label: string;
      kind: string;
    }>;
    expect(targets[0]).toEqual({ id: 'vscode-chat', label: 'VS Code Chat', kind: 'vscode-chat' });
    expect(targets[1]).toEqual({ id: 'term:0', label: 'zsh', kind: 'terminal' });

    const chat = await handleGraphifyRpc('chat.send', { text: 'hello graph', enter: false }, { manager });
    expect(chat).toEqual({ ok: true, delivery: 'vscode-chat', targetLabel: 'VS Code Chat' });
    expect(state.executed[0]).toEqual({
      command: 'workbench.action.chat.open',
      args: [{ query: 'hello graph', isPartialQuery: true }]
    });

    const submitted = await handleGraphifyRpc(
      'chat.send',
      { targetId: 'vscode-chat', text: 'go', enter: true },
      { manager }
    );
    expect(submitted).toMatchObject({ ok: true, delivery: 'vscode-chat' });
    expect(state.executed[1]?.args).toEqual([{ query: 'go', isPartialQuery: false }]);

    const terminalSend = await handleGraphifyRpc(
      'chat.send',
      { targetId: 'term:0', text: 'ls', enter: true },
      { manager }
    );
    expect(terminalSend).toEqual({ ok: true, delivery: 'terminal', targetLabel: 'zsh' });
    expect(shell.sent).toEqual([{ text: 'ls', addNewLine: true }]);
    expect(shell.showCount).toBe(1);

    state.failCommands.add('workbench.action.chat.open');
    state.activeTerminal = shell;
    const fallback = await handleGraphifyRpc('chat.send', { text: 'fallback', enter: false }, { manager });
    expect(fallback).toMatchObject({ ok: true, delivery: 'terminal', targetLabel: 'zsh' });
    expect(shell.sent[1]).toEqual({ text: 'fallback', addNewLine: false });

    state.activeTerminal = undefined;
    const clipboard = await handleGraphifyRpc('chat.send', { text: 'nowhere', enter: true }, { manager });
    expect(clipboard).toMatchObject({ ok: false, delivery: 'clipboard-fallback' });

    const launched = await handleGraphifyRpc(
      'agent.launch',
      { agent: 'claude', prompt: 'explain alpha' },
      { manager }
    );
    expect(launched).toEqual({ ok: true });
    const agentTerm = state.terminals[state.terminals.length - 1];
    expect(agentTerm?.name).toBe('claude');
    expect(agentTerm?.sent).toEqual([{ text: 'explain alpha', addNewLine: true }]);
    expect(agentTerm?.showCount).toBe(1);

    const rejected = await handleGraphifyRpc('agent.launch', { agent: 'gemini', prompt: 'nope' }, { manager });
    expect(rejected).toMatchObject({ ok: false });

    const seen: Array<{ nodeId?: string; lens?: string; dagMode?: string }> = [];
    const navigated = await handleGraphifyRpc(
      'graph.navigate',
      { lens: 'dag', dagMode: 'blast', nodeId: 'alpha' },
      { manager, onNavigate: (payload) => seen.push(payload) }
    );
    expect(navigated).toEqual({ ok: true });
    expect(seen).toEqual([{ lens: 'dag', dagMode: 'blast', nodeId: 'alpha' }]);
  });
});

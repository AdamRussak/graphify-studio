import fs from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import { NAV_BRIDGE_FILE, readNavSignal } from '@graphify-studio/core';
import type { ExportPayload, GraphifyHostEvent } from '@graphify-studio/protocol';
import { GraphCodeLensProvider } from './codeLens.js';
import { GraphManager } from './graphManager.js';
import { handleGraphifyRpc, handleSaveExport } from './rpcHandler.js';
import { renderWebviewHtml } from './webviewHtml.js';

const CURSOR_DEBOUNCE_MS = 200;

interface GraphDocument extends vscode.CustomDocument {
  text: string;
}

interface InboundMessage {
  type?: string;
  id?: string;
  method?: string;
  input?: unknown;
  payload?: ExportPayload;
}

export function activate(context: vscode.ExtensionContext): void {
  const manager = new GraphManager();
  const webviews = new Set<vscode.Webview>();
  let panel: vscode.WebviewPanel | undefined;
  let cursorTimer: ReturnType<typeof setTimeout> | undefined;
  let lastActiveWorkspaceId: string | undefined = manager.getActiveWorkspace()?.id;

  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  status.command = 'graphifyStudio.open';
  status.name = 'Graphify Studio';

  const post = (event: GraphifyHostEvent) => {
    for (const webview of webviews) void webview.postMessage({ type: 'event', event });
  };

  const refreshStatus = () => {
    const active = manager.getActiveWorkspace();
    const summary = active?.index.getSummary();
    if (!summary?.loaded) {
      status.text = '$(layers) Graphify';
      status.backgroundColor = undefined;
      status.tooltip = summary?.error || 'No graph loaded';
    } else if (summary.freshness.isStale) {
      status.text = '$(warning) Graphify stale';
      status.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
      status.tooltip = 'Graph is behind HEAD';
    } else {
      status.text = '$(check) Graphify';
      status.backgroundColor = undefined;
      status.tooltip = 'Graph is up to date';
    }
    status.show();
  };

  const wire = (webview: vscode.Webview, documentText?: () => string | null, workspaceId?: string) => {
    webviews.add(webview);
    return webview.onDidReceiveMessage(async (message: InboundMessage & Partial<ExportPayload>) => {
      if (!message || typeof message !== 'object') return;
      if (message.type === 'save-export') {
        const exportPayload =
          message.payload ??
          (typeof message.filename === 'string' && typeof message.content === 'string'
            ? {
                filename: message.filename,
                mimeType: message.mimeType ?? 'application/octet-stream',
                content: message.content,
                encoding: message.encoding ?? 'utf8'
              }
            : undefined);
        try {
          const result = await handleSaveExport(exportPayload);
          if (typeof message.id === 'string') {
            await webview.postMessage({ type: 'rpc-result', id: message.id, result });
          }
        } catch (error) {
          if (typeof message.id === 'string') {
            await webview.postMessage({
              type: 'rpc-result',
              id: message.id,
              error: error instanceof Error ? error.message : String(error)
            });
          }
        }
        return;
      }
      if (typeof message.id !== 'string') return;
      try {
        if (message.type !== 'rpc' || typeof message.method !== 'string') return;
        const result = await handleGraphifyRpc(message.method, message.input, {
          manager,
          documentText: documentText?.() ?? null,
          documentWorkspaceId: workspaceId,
          onNavigate: (payload) => {
            openPanel();
            post({ type: 'graph.navigate', payload });
          }
        });
        await webview.postMessage({ type: 'rpc-result', id: message.id, result });
      } catch (error) {
        await webview.postMessage({
          type: 'rpc-result',
          id: message.id,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    });
  };

  const webviewOptions = (): vscode.WebviewOptions => ({
    enableScripts: true,
    localResourceRoots: [vscode.Uri.file(context.extensionPath)]
  });

  function openPanel(nodeId?: string) {
    if (panel) {
      panel.reveal(vscode.ViewColumn.Beside);
    } else {
      panel = vscode.window.createWebviewPanel(
        'graphifyStudio.panel',
        'Graphify Studio',
        vscode.ViewColumn.Beside,
        { ...webviewOptions(), retainContextWhenHidden: true }
      );
      panel.webview.html = renderWebviewHtml({
        extensionPath: context.extensionPath,
        webview: panel.webview,
        surface: 'panel'
      });
      const messages = wire(panel.webview);
      context.subscriptions.push(messages);
      const opened = panel;
      opened.onDidDispose(() => {
        webviews.delete(opened.webview);
        messages.dispose();
        if (panel === opened) panel = undefined;
      });
    }
    if (nodeId) {
      const active = manager.getActiveWorkspace();
      post({
        type: 'cursor.focus',
        workspaceId: active?.id ?? '',
        sourceFile: vscode.window.activeTextEditor?.document.uri.fsPath ?? '',
        matchedNodeId: nodeId
      });
    }
  }

  const scheduleCursorSync = () => {
    const enabled = vscode.workspace.getConfiguration('graphifyStudio').get<boolean>('syncCursor');
    if (enabled === false) return;
    if (cursorTimer) clearTimeout(cursorTimer);
    cursorTimer = setTimeout(() => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
      const line = editor.selection.active.line + 1;
      const node = manager.findNodeAtCursor(editor.document.uri, line);
      const relative = folder
        ? editor.document.uri.fsPath.slice(folder.uri.fsPath.length).replace(/^[/\\]/, '')
        : editor.document.uri.fsPath;
      post({
        type: 'cursor.focus',
        workspaceId: folder?.uri.fsPath ?? '',
        sourceFile: relative,
        line,
        matchedNodeId: node?.id
      });
    }, CURSOR_DEBOUNCE_MS);
  };

  const sidebar: vscode.WebviewViewProvider = {
    resolveWebviewView(webviewView) {
      webviewView.webview.options = webviewOptions();
      webviewView.webview.html = renderWebviewHtml({
        extensionPath: context.extensionPath,
        webview: webviewView.webview,
        surface: 'panel'
      });
      context.subscriptions.push(wire(webviewView.webview));
      webviewView.onDidDispose(() => webviews.delete(webviewView.webview));
    }
  };

  const customEditor: vscode.CustomReadonlyEditorProvider<GraphDocument> = {
    async openCustomDocument(uri) {
      const bytes = await vscode.workspace.fs.readFile(uri);
      const text = new TextDecoder().decode(bytes);
      return { uri, text, dispose() {} };
    },
    resolveCustomEditor(document, webviewPanel) {
      webviewPanel.webview.options = webviewOptions();
      webviewPanel.webview.html = renderWebviewHtml({
        extensionPath: context.extensionPath,
        webview: webviewPanel.webview,
        surface: 'editor'
      });
      const folder = vscode.workspace.getWorkspaceFolder(document.uri);
      context.subscriptions.push(
        wire(webviewPanel.webview, () => document.text, folder?.uri.fsPath ?? document.uri.toString())
      );
      webviewPanel.onDidDispose(() => webviews.delete(webviewPanel.webview));
    }
  };

  context.subscriptions.push(
    manager,
    status,
    manager.onDidUpdate(() => refreshStatus()),
    vscode.commands.registerCommand('graphifyStudio.open', () => openPanel()),
    vscode.commands.registerCommand('graphifyStudio.refresh', () => {
      manager.refresh();
      refreshStatus();
    }),
    vscode.commands.registerCommand('graphifyStudio.showBlastRadius', (nodeId?: string) => {
      const resolved =
        nodeId ??
        (vscode.window.activeTextEditor
          ? manager.findNodeAtCursor(
              vscode.window.activeTextEditor.document.uri,
              vscode.window.activeTextEditor.selection.active.line + 1
            )?.id
          : undefined);
      openPanel(resolved);
    }),
    vscode.window.registerWebviewViewProvider('graphifyStudio.sidebar', sidebar),
    vscode.window.registerCustomEditorProvider('graphifyStudio.graphEditor', customEditor, {
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: false
    }),
    vscode.languages.registerCodeLensProvider({ scheme: 'file' }, new GraphCodeLensProvider(manager)),
    vscode.window.onDidChangeActiveTextEditor(() => {
      const active = manager.getActiveWorkspace();
      if (active && active.id !== lastActiveWorkspaceId) {
        lastActiveWorkspaceId = active.id;
        refreshStatus();
        post({
          type: 'graph.updated',
          workspaceId: active.id,
          summary: active.index.getSummary()
        });
      }
      scheduleCursorSync();
    }),
    vscode.window.onDidChangeTextEditorSelection(() => scheduleCursorSync()),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('graphifyStudio')) {
        manager.refresh();
        refreshStatus();
      }
    })
  );

  let lastNavTs = 0;
  try {
    const existing = readNavSignal();
    lastNavTs = existing?.ts ?? 0;
    const navDir = path.dirname(NAV_BRIDGE_FILE);
    const navBase = path.basename(NAV_BRIDGE_FILE);
    const navWatcher = fs.watch(navDir, (_event, filename) => {
      if (filename && filename !== navBase && !String(filename).endsWith(navBase)) return;
      try {
        const signal = readNavSignal();
        if (!signal || signal.ts <= lastNavTs) return;
        lastNavTs = signal.ts;
        openPanel();
        post({ type: 'graph.navigate', payload: signal.payload });
      } catch {
        // A partial write is ignored until the next change.
      }
    });
    context.subscriptions.push({
      dispose: () => {
        navWatcher.close();
      }
    });
  } catch {
    // The temp directory cannot be watched in this host.
  }

  refreshStatus();
  scheduleCursorSync();
}

export function deactivate(): void {
  // GraphManager and status bar items are disposed via context.subscriptions.
}

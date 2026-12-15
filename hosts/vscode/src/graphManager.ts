import path from 'node:path';
import * as vscode from 'vscode';
import { GraphIndex } from '@graphify-studio/core';
import type { IndexedNode } from '@graphify-studio/core';

const DEFAULT_GRAPH_PATH = 'graphify-out/graph.json';
const RELOAD_DEBOUNCE_MS = 300;

export interface ManagedWorkspace {
  id: string;
  name: string;
  path: string;
  folder: vscode.WorkspaceFolder;
  index: GraphIndex;
}

export class GraphManager implements vscode.Disposable {
  private readonly indexes = new Map<string, GraphIndex>();
  private readonly virtual = new Map<string, GraphIndex>();
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly updated = new vscode.EventEmitter<void>();
  private reloadTimer: ReturnType<typeof setTimeout> | undefined;

  readonly onDidUpdate = this.updated.event;

  constructor() {
    const watcher = vscode.workspace.createFileSystemWatcher('**/graphify-out/graph.json');
    this.subscriptions.push(
      watcher,
      watcher.onDidChange(() => this.scheduleReload()),
      watcher.onDidCreate(() => this.scheduleReload()),
      watcher.onDidDelete(() => this.scheduleReload()),
      this.updated
    );
    this.reloadAll();
  }

  dispose(): void {
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    for (const subscription of this.subscriptions) subscription.dispose();
    this.indexes.clear();
    this.virtual.clear();
  }

  graphPathSetting(): string {
    const configured = vscode.workspace.getConfiguration('graphifyStudio').get<string>('graphPath');
    return configured && configured.trim().length > 0 ? configured.trim() : DEFAULT_GRAPH_PATH;
  }

  listWorkspaces(): ManagedWorkspace[] {
    const folders = vscode.workspace.workspaceFolders ?? [];
    return folders.map((folder) => this.bind(folder));
  }

  getActiveWorkspace(): ManagedWorkspace | undefined {
    const editor = vscode.window.activeTextEditor;
    if (editor) {
      const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
      if (folder) return this.bind(folder);
    }
    const folders = vscode.workspace.workspaceFolders ?? [];
    return folders[0] ? this.bind(folders[0]) : undefined;
  }

  resolveWorkspace(workspaceId?: string): ManagedWorkspace | undefined {
    const workspaces = this.listWorkspaces();
    if (workspaceId) {
      const match = workspaces.find(
        (workspace) => workspace.id === workspaceId || workspace.name === workspaceId
      );
      if (match) return match;
    }
    return this.getActiveWorkspace() ?? workspaces[0];
  }

  getIndex(folder: vscode.WorkspaceFolder): GraphIndex {
    return this.bind(folder).index;
  }

  resolveIndex(workspaceId?: string): GraphIndex | undefined {
    if (workspaceId && this.virtual.has(workspaceId)) return this.virtual.get(workspaceId);
    return this.resolveWorkspace(workspaceId)?.index;
  }

  loadVirtual(workspaceId: string, workspaceName: string, rawGraphText: string, rawAnalysisText?: string | null): GraphIndex {
    const index = GraphIndex.fromRawText(rawGraphText, rawAnalysisText ?? null, {
      workspaceId,
      workspaceName,
      graphPath: null
    });
    this.virtual.set(workspaceId, index);
    return index;
  }

  findNodeAtCursor(uri: vscode.Uri, line: number): IndexedNode | null {
    const folder = vscode.workspace.getWorkspaceFolder(uri);
    if (!folder) return null;
    const relative = path.relative(folder.uri.fsPath, uri.fsPath).split(path.sep).join('/');
    return this.getIndex(folder).findNodeAtLocation(relative, line);
  }

  refresh(): void {
    this.virtual.clear();
    this.reloadAll();
    this.updated.fire();
  }

  private bind(folder: vscode.WorkspaceFolder): ManagedWorkspace {
    const id = folder.uri.fsPath;
    let index = this.indexes.get(id);
    if (!index) {
      index = GraphIndex.fromDirectory(id, id, folder.name, this.graphPathSetting());
      this.indexes.set(id, index);
    }
    return { id, name: folder.name, path: id, folder, index };
  }

  private reloadAll(): void {
    this.indexes.clear();
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      this.indexes.set(
        folder.uri.fsPath,
        GraphIndex.fromDirectory(folder.uri.fsPath, folder.uri.fsPath, folder.name, this.graphPathSetting())
      );
    }
  }

  private scheduleReload(): void {
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => {
      this.reloadTimer = undefined;
      this.refresh();
    }, RELOAD_DEBOUNCE_MS);
  }
}

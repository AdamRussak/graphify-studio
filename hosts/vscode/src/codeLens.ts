import path from 'node:path';
import * as vscode from 'vscode';
import type { GraphManager } from './graphManager.js';

export class GraphCodeLensProvider implements vscode.CodeLensProvider {
  constructor(private readonly manager: GraphManager) {}

  provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
    const enabled = vscode.workspace.getConfiguration('graphifyStudio').get<boolean>('enableCodeLens');
    if (enabled === false) return [];

    const folder = vscode.workspace.getWorkspaceFolder(document.uri);
    if (!folder) return [];
    const index = this.manager.getIndex(folder);
    if (!index.loaded) return [];

    const relative = path.relative(folder.uri.fsPath, document.uri.fsPath).split(path.sep).join('/');
    const found = index.search({ query: relative, limit: 100 });
    const lenses: vscode.CodeLens[] = [];
    const seen = new Set<string>();

    for (const hit of found.hits) {
      if (!sameFile(hit.sourceFile, relative) || seen.has(hit.id)) continue;
      seen.add(hit.id);
      const line = lineOf(hit.sourceLocation);
      if (!line) continue;
      const detail = index.getNodeDetail(hit.id);
      let callers = 0;
      if (detail) {
        for (const group of Object.values(detail.incoming)) callers += group.length;
      }
      lenses.push(
        new vscode.CodeLens(new vscode.Range(line - 1, 0, line - 1, 0), {
          title: `${callers} callers • Show blast radius`,
          command: 'graphifyStudio.showBlastRadius',
          arguments: [hit.id]
        })
      );
    }
    return lenses;
  }
}

function sameFile(sourceFile: string | undefined, relative: string): boolean {
  if (!sourceFile) return false;
  const file = sourceFile.replace(/\\/g, '/').replace(/^\.\//, '');
  const norm = relative.replace(/\\/g, '/').replace(/^\.\//, '');
  return file === norm || norm.endsWith(`/${file}`) || file.endsWith(`/${norm}`);
}

function lineOf(location?: string): number | undefined {
  if (!location) return undefined;
  const match = location.match(/(\d+)/);
  if (!match) return undefined;
  const value = Number.parseInt(match[1] ?? '', 10);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

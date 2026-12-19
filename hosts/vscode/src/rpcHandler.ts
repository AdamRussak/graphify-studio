import path from 'node:path';
import * as vscode from 'vscode';
import { buildContextPacket, resolveSafeWorkspaceFile, runGraphifySync, sanitizeNavPayload } from '@graphify-studio/core';
import type {
  AgentLaunchResult,
  ChatSendResult,
  ChatTarget,
  ContextPacketRequest,
  ContextPacketResult,
  EditorOpenRequest,
  EditorOpenResult,
  ExportPayload,
  SaveExportResult,
  GraphNavigatePayload,
  GraphSyncMode,
  GraphSyncResult,
  GraphifyRpcMethod,
  MacroPageRequest,
  SearchRequest,
  SubgraphRequest
} from '@graphify-studio/protocol';
import type { GraphManager } from './graphManager.js';

const LAUNCHABLE_AGENTS = new Set([
  'claude',
  'cursor',
  'antigravity',
  'codex',
  'copilot',
  'opencode',
  'pi'
]);

export interface RpcContext {
  manager: GraphManager;
  documentText?: string | null;
  documentAnalysisText?: string | null;
  documentWorkspaceId?: string;
  onNavigate?: (payload: GraphNavigatePayload) => void;
}

function asRecord(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
}

function workspaceIdOf(input: unknown): string | undefined {
  const value = asRecord(input).workspaceId;
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export async function handleGraphifyRpc(
  method: string,
  input: unknown,
  context: RpcContext
): Promise<unknown> {
  if (method === 'save-export') {
    return handleSaveExport(asRecord(input) as unknown as ExportPayload, context);
  }

  const manager = context.manager;
  switch (method as GraphifyRpcMethod) {
    case 'workspaces.list':
      return manager.listWorkspaces().map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        path: workspace.path,
        branch: null,
        hasGraph: workspace.index.loaded
      }));
    case 'graph.summary': {
      const record = asRecord(input);
      const filter =
        typeof record.language === 'string' || typeof record.folder === 'string'
          ? {
              language: typeof record.language === 'string' ? record.language : undefined,
              folder: typeof record.folder === 'string' ? record.folder : undefined
            }
          : undefined;
      const rawGraphText =
        typeof record.rawGraphText === 'string' ? record.rawGraphText : context.documentText ?? undefined;
      if (typeof rawGraphText === 'string') {
        const workspaceId = workspaceIdOf(input) ?? context.documentWorkspaceId ?? 'document';
        const workspace = manager.resolveWorkspace(workspaceId);
        const rawAnalysisText =
          typeof record.rawAnalysisText === 'string'
            ? record.rawAnalysisText
            : record.rawAnalysisText === null
              ? null
              : context.documentAnalysisText ?? null;
        return manager
          .loadVirtual(workspaceId, workspace?.name ?? 'Graph document', rawGraphText, rawAnalysisText)
          .getSummary(filter);
      }
      const index = manager.resolveIndex(workspaceIdOf(input));
      return (
        index?.getSummary(filter) ??
        emptySummary(workspaceIdOf(input) ?? 'none', 'No workspace is open')
      );
    }
    case 'graph.macroPage': {
      const request = asRecord(input) as MacroPageRequest;
      const index = manager.resolveIndex(request.workspaceId);
      return index?.getMacroPage(request) ?? { mode: 'full', page: 0, totalPages: 0, nextCursor: null, nodes: [], edges: [], totalNodes: 0, totalEdges: 0 };
    }
    case 'graph.subgraph': {
      const request = asRecord(input) as unknown as SubgraphRequest;
      const index = manager.resolveIndex(request.workspaceId);
      if (!index) {
        return { mode: request.mode ?? 'ego', nodes: [], edges: [], truncated: false, totalMatched: 0 };
      }
      return index.getSubgraph(request);
    }
    case 'graph.nodeDetail': {
      const record = asRecord(input);
      const id = typeof record.id === 'string' ? record.id : '';
      return manager.resolveIndex(workspaceIdOf(input))?.getNodeDetail(id) ?? null;
    }
    case 'graph.search': {
      const request = asRecord(input) as unknown as SearchRequest;
      const index = manager.resolveIndex(request.workspaceId);
      return index?.search({ ...request, query: request.query ?? '' }) ?? { hits: [], total: 0 };
    }
    case 'graph.reload': {
      manager.refresh();
      const index = manager.resolveIndex(workspaceIdOf(input));
      return index?.getSummary() ?? emptySummary(workspaceIdOf(input) ?? 'none', 'No workspace is open');
    }
    case 'graph.sync': {
      const record = asRecord(input);
      const mode: GraphSyncMode = record.mode === 'extract' ? 'extract' : 'update';
      const workspace = manager.resolveWorkspace(workspaceIdOf(input));
      if (!workspace) {
        const res: GraphSyncResult = {
          ok: false,
          mode,
          durationMs: 0,
          command: mode === 'extract' ? 'graphify extract . --code-only' : 'graphify update .',
          error: 'No workspace is open to scan.'
        };
        return res;
      }
      const result = await runGraphifySync(workspace.path, mode, manager.graphPathSetting());
      if (!result.ok) {
        return result;
      }
      manager.refresh();
      const summary = manager.resolveIndex(workspace.id)?.getSummary();
      return { ...result, summary };
    }
    case 'editor.open':
      return openEditor(asRecord(input) as unknown as EditorOpenRequest, manager);
    case 'context.build':
      return buildContext(input, manager);
    case 'chat.targets':
      return listChatTargets();
    case 'chat.send':
      return sendChat(asRecord(input));
    case 'agent.launch':
      return launchAgent(asRecord(input));
    case 'graph.navigate':
      return navigateGraph(input, context);
    default:
      throw new Error(`Unknown Graphify method: ${method}`);
  }
}

export async function handleSaveExport(
  payload: ExportPayload | undefined,
  _context?: RpcContext
): Promise<SaveExportResult> {
  if (!payload || typeof payload.content !== 'string' || typeof payload.filename !== 'string') {
    return { saved: false };
  }
  const uri = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(payload.filename),
    saveLabel: 'Export',
    filters: filtersFor(payload)
  });
  if (!uri) return { saved: false, cancelled: true };
  const bytes =
    payload.encoding === 'base64'
      ? Buffer.from(payload.content, 'base64')
      : Buffer.from(payload.content, 'utf8');
  await vscode.workspace.fs.writeFile(uri, bytes);
  return { saved: true };
}

export async function openEditor(
  input: EditorOpenRequest,
  manager: GraphManager
): Promise<EditorOpenResult> {
  const sourceFile = input?.sourceFile ?? '';
  const workspace = manager.resolveWorkspace(input?.workspaceId);
  if (!workspace) return { opened: false, note: 'No workspace is open' };
  const safe = resolveSafeWorkspaceFile(workspace.path, sourceFile);
  if (!safe) return { opened: false, note: 'Blocked path outside workspace' };
  const line = typeof input.line === 'number' && input.line > 0 ? input.line : undefined;
  const options: vscode.TextDocumentShowOptions = { viewColumn: vscode.ViewColumn.One };
  if (line) {
    options.selection = new vscode.Range(line - 1, 0, line - 1, 0);
  }
  await vscode.window.showTextDocument(vscode.Uri.file(safe), options);
  return {
    opened: true,
    copiedLocation: line ? `${sourceFile}:L${line}` : undefined,
    note: line ? `Opened ${sourceFile} (jump to L${line})` : undefined
  };
}

function buildContext(input: unknown, manager: GraphManager): ContextPacketResult {
  const record = asRecord(input);
  const request = record as unknown as ContextPacketRequest;
  const index = manager.resolveIndex(workspaceIdOf(input));
  if (!index) {
    return {
      title: 'No Graph',
      markdown: '## Graphify Context\n- No workspace is open.',
      tokenEstimate: 8,
      nodeCount: 0,
      fileCount: 0
    };
  }
  return buildContextPacket(index, request.kind ? request : { ...request, kind: 'node' });
}

function listChatTargets(): ChatTarget[] {
  const targets: ChatTarget[] = [{ id: 'vscode-chat', label: 'VS Code Chat', kind: 'vscode-chat' }];
  vscode.window.terminals.forEach((term, idx) => {
    targets.push({ id: `term:${idx}`, label: term.name, kind: 'terminal' });
  });
  return targets;
}

async function sendChat(record: Record<string, unknown>): Promise<ChatSendResult> {
  const text = typeof record.text === 'string' ? record.text : '';
  const enter = Boolean(record.enter);
  const targetId = typeof record.targetId === 'string' && record.targetId.length > 0 ? record.targetId : undefined;

  if (targetId?.startsWith('term:')) {
    const idx = Number(targetId.slice('term:'.length));
    const term = Number.isInteger(idx) ? vscode.window.terminals[idx] : undefined;
    if (!term) return { ok: false, delivery: 'terminal', error: `No terminal for ${targetId}` };
    term.sendText(text, enter);
    term.show(true);
    return { ok: true, delivery: 'terminal', targetLabel: term.name };
  }

  if (!targetId || targetId === 'vscode-chat') {
    try {
      await vscode.commands.executeCommand('workbench.action.chat.open', {
        query: text,
        isPartialQuery: !enter
      });
      return { ok: true, delivery: 'vscode-chat', targetLabel: 'VS Code Chat' };
    } catch (error) {
      const active = vscode.window.activeTerminal;
      if (active) {
        active.sendText(text, enter);
        active.show(true);
        return { ok: true, delivery: 'terminal', targetLabel: active.name };
      }
      return {
        ok: false,
        delivery: 'clipboard-fallback',
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  return { ok: false, delivery: 'terminal', error: `Unknown target: ${targetId}` };
}

async function launchAgent(record: Record<string, unknown>): Promise<AgentLaunchResult> {
  const agent = typeof record.agent === 'string' ? record.agent : '';
  const prompt = typeof record.prompt === 'string' ? record.prompt : '';
  if (!LAUNCHABLE_AGENTS.has(agent)) {
    return { ok: false, error: `Unknown agent: ${agent || 'missing'}` };
  }
  try {
    const terminal = vscode.window.createTerminal({ name: agent });
    terminal.show(true);
    if (prompt) terminal.sendText(prompt, true);
    return { ok: true };
  } catch (terminalError) {
    try {
      await vscode.commands.executeCommand('workbench.action.chat.open', {
        query: prompt,
        isPartialQuery: false
      });
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || terminalError);
      return { ok: false, error: message };
    }
  }
}

function navigateGraph(input: unknown, context: RpcContext): { ok: boolean } {
  const payload = sanitizeNavPayload(input);
  if (!payload) return { ok: false };
  context.onNavigate?.(payload);
  return { ok: true };
}

function filtersFor(payload: ExportPayload): Record<string, string[]> {
  const extension = path.extname(payload.filename).replace(/^\./, '');
  if (!extension) return { All: ['*'] };
  return { Export: [extension] };
}

function emptySummary(workspaceId: string, error: string) {
  return {
    workspaceId,
    workspaceName: workspaceId,
    graphPath: null,
    loaded: false,
    error,
    freshness: {
      builtAtCommit: null,
      headCommit: null,
      isStale: false,
      graphifyVersion: null,
      schemaVersion: null
    },
    stats: {
      nodes: 0,
      links: 0,
      communities: 0,
      files: 0,
      extractedLinks: 0,
      inferredLinks: 0,
      relations: {},
      fileTypes: {}
    },
    communities: [],
    gods: [],
    cycles: [],
    surprises: [],
    superGraphThresholdExceeded: false
  };
}

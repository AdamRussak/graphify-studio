import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PLUGIN_VERSION } from 'plugin-version';
import {
  GraphIndex,
  buildContextPacket,
  writeNavSignal
} from '@graphify-studio/core';
import type {
  ContextPacketKind,
  ContextPacketRequest,
  ContextPacketResult,
  GraphNavigatePayload,
  NodeDetail,
  PromptTemplateId
} from '@graphify-studio/protocol';

const PROTOCOL_VERSION = '2024-11-05';
export const SERVER_INFO = { name: 'graphify-studio', version: PLUGIN_VERSION };
const CONTEXT_KINDS = new Set<ContextPacketKind>([
  'node',
  'subgraph',
  'community',
  'cycle',
  'surprise',
  'pinned'
]);
const PROMPT_TEMPLATES = new Set<PromptTemplateId>([
  'none',
  'explain',
  'refactor',
  'break-cycle',
  'tests',
  'trace'
]);

export interface McpJsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: unknown;
}

export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

interface ToolText {
  content: Array<{ type: 'text'; text: string }>;
  isError?: true;
}

const TOOLS = [
  {
    name: 'graphify_focus_node',
    description:
      'Focus a graph node in Graphify Studio by exact id or label, and return its file:line metadata.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: { type: 'string', description: 'Repository root. Defaults to the current working directory.' },
        node: { type: 'string', description: 'Node id or label.' },
        lens: { type: 'string', enum: ['map', 'dag'] },
        dagMode: { type: 'string', enum: ['ego', 'blast'] },
        note: { type: 'string' }
      },
      required: ['node']
    }
  },
  {
    name: 'graphify_show_path',
    description: 'Show the shortest path between two symbols and focus that path in the DAG.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: { type: 'string' },
        from: { type: 'string', description: 'Start node id or label.' },
        to: { type: 'string', description: 'End node id or label.' },
        note: { type: 'string' }
      },
      required: ['from', 'to']
    }
  },
  {
    name: 'graphify_show_community',
    description: 'Focus a community, language, or folder in the live graph and return its Markdown brief.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: { type: 'string' },
        communityId: { type: 'string' },
        language: { type: 'string' },
        folder: { type: 'string' },
        note: { type: 'string' }
      }
    }
  },
  {
    name: 'graphify_get_context',
    description: 'Build a compact Markdown context packet for a node, subgraph, community, or pinned set.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: { type: 'string' },
        kind: {
          type: 'string',
          enum: ['node', 'subgraph', 'community', 'cycle', 'surprise', 'pinned']
        },
        node: { type: 'string', description: 'Node id or label.' },
        nodes: { type: 'array', items: { type: 'string' }, description: 'Node ids or labels.' },
        communityId: { type: 'string' },
        depth: { type: 'number' },
        promptTemplate: {
          type: 'string',
          enum: ['none', 'explain', 'refactor', 'break-cycle', 'tests', 'trace']
        },
        language: { type: 'string' },
        folder: { type: 'string' }
      },
      required: ['kind']
    }
  }
];

class JsonRpcError extends Error {
  constructor(
    readonly code: number,
    message: string
  ) {
    super(message);
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function optionalString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function repoDir(args: Record<string, unknown>): string {
  const given = optionalString(args, 'repoPath');
  return path.resolve(given ?? process.cwd());
}

function loadIndex(dir: string): GraphIndex {
  const name = path.basename(dir) || dir;
  return GraphIndex.fromDirectory(dir, dir, name);
}

function resolveNode(index: GraphIndex, query: string): NodeDetail | null {
  const direct = index.getNodeDetail(query);
  if (direct) return direct;
  const hit = index.search({ query, limit: 1 }).hits[0];
  if (!hit) return null;
  return index.getNodeDetail(hit.id);
}

function requireNode(index: GraphIndex, query: string | undefined, label: string): NodeDetail {
  if (!query) throw new Error(`${label} is required`);
  const detail = resolveNode(index, query);
  if (!detail) throw new Error(`Node not found: ${query}`);
  return detail;
}

function fileLine(detail: NodeDetail): { file: string | null; line: number | null; location: string } {
  const file = detail.sourceFile ?? null;
  const line = detail.line ?? null;
  const location = file ? (line ? `${file}:${line}` : file) : 'external';
  return { file, line, location };
}

function focusNode(args: Record<string, unknown>): Record<string, unknown> {
  const index = loadIndex(repoDir(args));
  const detail = requireNode(index, optionalString(args, 'node'), 'node');
  if (args.lens !== undefined && args.lens !== 'map' && args.lens !== 'dag') {
    throw new Error('lens must be map or dag');
  }
  if (args.dagMode !== undefined && args.dagMode !== 'ego' && args.dagMode !== 'blast') {
    throw new Error('dagMode must be ego or blast');
  }
  const lens = args.lens === 'dag' ? 'dag' : 'map';
  const dagMode = lens === 'dag' ? (args.dagMode === 'blast' ? 'blast' : 'ego') : undefined;
  const payload: GraphNavigatePayload = {
    lens,
    nodeId: detail.id,
    note: optionalString(args, 'note')
  };
  if (dagMode) payload.dagMode = dagMode;
  writeNavSignal(payload);
  const located = fileLine(detail);
  return {
    id: detail.id,
    label: detail.label,
    community: detail.community,
    communityLabel: detail.communityLabel,
    file: located.file,
    line: located.line,
    location: located.location,
    degree: detail.degree
  };
}

function showPath(args: Record<string, unknown>): ContextPacketResult {
  const index = loadIndex(repoDir(args));
  const from = requireNode(index, optionalString(args, 'from'), 'from');
  const to = requireNode(index, optionalString(args, 'to'), 'to');
  writeNavSignal({
    lens: 'dag',
    dagMode: 'path',
    nodeId: from.id,
    targetNodeId: to.id,
    note: optionalString(args, 'note')
  });
  return buildContextPacket(index, {
    kind: 'subgraph',
    subgraphMode: 'path',
    nodeId: from.id,
    targetNodeId: to.id
  });
}

function showCommunity(args: Record<string, unknown>): ContextPacketResult {
  const index = loadIndex(repoDir(args));
  const communityId = optionalString(args, 'communityId');
  const language = optionalString(args, 'language');
  const folder = optionalString(args, 'folder');
  const payload: GraphNavigatePayload = {
    lens: 'map',
    note: optionalString(args, 'note')
  };
  if (communityId) payload.communityId = communityId;
  if (language) payload.language = language;
  if (folder) payload.folder = folder;
  writeNavSignal(payload);
  return buildContextPacket(index, {
    kind: 'community',
    communityId,
    language,
    folder
  });
}

function getContext(args: Record<string, unknown>): ContextPacketResult {
  const kind = optionalString(args, 'kind');
  if (!kind || !CONTEXT_KINDS.has(kind as ContextPacketKind)) {
    throw new Error(`Unknown context kind: ${kind ?? 'missing'}`);
  }
  const index = loadIndex(repoDir(args));
  const request: ContextPacketRequest = { kind: kind as ContextPacketKind };
  if (args.node !== undefined) {
    request.nodeId = requireNode(index, optionalString(args, 'node'), 'node').id;
  }
  if (Array.isArray(args.nodes)) {
    request.nodeIds = args.nodes.map((item) => {
      if (typeof item !== 'string' || item.length === 0) throw new Error('nodes must be non-empty strings');
      return requireNode(index, item, 'node').id;
    });
  }
  const communityId = optionalString(args, 'communityId');
  if (communityId) request.communityId = communityId;
  if (typeof args.depth === 'number' && Number.isFinite(args.depth)) request.depth = args.depth;
  const template = optionalString(args, 'promptTemplate');
  if (template) {
    if (!PROMPT_TEMPLATES.has(template as PromptTemplateId)) {
      throw new Error(`Unknown promptTemplate: ${template}`);
    }
    request.promptTemplate = template as PromptTemplateId;
  }
  const language = optionalString(args, 'language');
  const folder = optionalString(args, 'folder');
  if (language) request.language = language;
  if (folder) request.folder = folder;
  return buildContextPacket(index, request);
}

function dispatchTool(name: string, args: Record<string, unknown>): unknown {
  switch (name) {
    case 'graphify_focus_node':
      return focusNode(args);
    case 'graphify_show_path':
      return showPath(args);
    case 'graphify_show_community':
      return showCommunity(args);
    case 'graphify_get_context':
      return getContext(args);
    default:
      throw new Error(`Unknown tool: ${name || 'missing'}`);
  }
}

function renderToolText(name: string, value: unknown): string {
  if (name === 'graphify_get_context' || name === 'graphify_show_community') {
    if (value && typeof value === 'object' && typeof (value as ContextPacketResult).markdown === 'string') {
      return (value as ContextPacketResult).markdown;
    }
  }
  return JSON.stringify(value);
}

function callTool(params: unknown): ToolText {
  const record = asRecord(params);
  const name = typeof record.name === 'string' ? record.name : '';
  const args = asRecord(record.arguments);
  try {
    const value = dispatchTool(name, args);
    return { content: [{ type: 'text', text: renderToolText(name, value) }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}

function dispatch(method: string, params: unknown): unknown {
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO
      };
    case 'ping':
      return {};
    case 'tools/list':
      return { tools: TOOLS };
    case 'tools/call':
      return callTool(params);
    default:
      throw new JsonRpcError(-32601, `Method not found: ${method}`);
  }
}

export async function handleMcpRequest(req: McpJsonRpcRequest): Promise<McpJsonRpcResponse | null> {
  const notification = req.id === undefined || req.id === null || req.method.startsWith('notifications/');
  if (req.method === 'notifications/initialized' || req.method.startsWith('notifications/')) {
    return null;
  }
  try {
    if (!req.method || typeof req.method !== 'string') {
      throw new JsonRpcError(-32600, 'Invalid Request');
    }
    const result = dispatch(req.method, req.params);
    if (notification) return null;
    return { jsonrpc: '2.0', id: req.id as string | number, result };
  } catch (error) {
    if (notification) return null;
    const code = error instanceof JsonRpcError ? error.code : -32603;
    const message = error instanceof Error ? error.message : String(error);
    return {
      jsonrpc: '2.0',
      id: (req.id ?? null) as string | number | null,
      error: { code, message }
    };
  }
}

function writeMessage(message: unknown): void {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

async function handleLine(line: string): Promise<void> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    writeMessage({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  if (!parsed || typeof parsed !== 'object' || typeof (parsed as McpJsonRpcRequest).method !== 'string') {
    const id =
      parsed && typeof parsed === 'object' && 'id' in parsed
        ? ((parsed as { id?: string | number | null }).id ?? null)
        : null;
    writeMessage({ jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid Request' } });
    return;
  }
  const response = await handleMcpRequest(parsed as McpJsonRpcRequest);
  if (response) writeMessage(response);
}

function startMcpStdio(): void {
  let buffer = '';
  let pending = Promise.resolve();
  const enqueue = (line: string) => {
    pending = pending.then(() => handleLine(line)).catch(() => undefined);
  };
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk: string) => {
    buffer += chunk;
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) enqueue(line);
      newline = buffer.indexOf('\n');
    }
  });
  process.stdin.on('end', () => {
    const tail = buffer.trim();
    buffer = '';
    if (tail) enqueue(tail);
    void pending.finally(() => {
      process.stdout.write('', () => {
        process.exit(0);
      });
    });
  });
}

function runningAsCli(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(entry)).href;
  } catch {
    return false;
  }
}

if (runningAsCli()) {
  startMcpStdio();
}

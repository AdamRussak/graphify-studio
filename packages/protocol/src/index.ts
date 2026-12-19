export interface RawGraphNode {
  id: string;
  label: string;
  norm_label?: string;
  community?: string | number;
  community_name?: string;
  file_type?: string;
  source_file?: string;
  source_location?: string;
  _callable?: boolean;
  _callable_class?: boolean;
  external?: boolean;
  type?: string;
  metadata?: Record<string, unknown>;
}

export interface RawGraphLink {
  source: string;
  target: string;
  relation: string;
  confidence?: string;
  confidence_score?: number;
  weight?: number;
  source_file?: string;
  source_location?: string;
  context?: string;
}

export interface RawGraphJson {
  directed?: boolean;
  multigraph?: boolean;
  graph?: {
    schema_version?: string;
    graphify_version?: string;
    [key: string]: unknown;
  };
  nodes: RawGraphNode[];
  links: RawGraphLink[];
  hyperedges?: unknown[];
  built_at_commit?: string;
}

export interface RawAnalysisJson {
  communities?: Record<string, string[]>;
  cohesion?: Record<string, number>;
  gods?: Array<{
    id: string;
    label: string;
    degree: number;
  }>;
  surprises?: Array<{
    source: string;
    target: string;
    source_files?: string[];
    confidence?: string;
    relation?: string;
    why?: string;
  }>;
  tokens?: Record<string, unknown>;
}

export interface WorkspaceInfo {
  id: string;
  name: string;
  path: string;
  branch?: string | null;
  hasGraph: boolean;
}

export interface FreshnessInfo {
  builtAtCommit: string | null;
  headCommit: string | null;
  isStale: boolean;
  graphifyVersion: string | null;
  schemaVersion: string | null;
}

export interface CommunitySummary {
  id: string;
  label: string;
  nodeCount: number;
  fileCount: number;
  cohesion: number;
  topNodes: Array<{ id: string; label: string; degree: number }>;
  color: string;
}

export interface CycleInfo {
  files: string[];
  length: number;
}

export interface FacetCount {
  id: string;
  label: string;
  count: number;
}

export interface GodNodeInfo {
  id: string;
  label: string;
  degree: number;
  community: string;
  fileType?: string;
  sourceFile?: string;
  sourceLocation?: string;
}

export interface SurpriseInfo {
  source: string;
  target: string;
  sourceId?: string;
  targetId?: string;
  sourceFiles: string[];
  relation: string;
  confidence: string;
  why: string;
}

export interface GraphStats {
  nodes: number;
  links: number;
  communities: number;
  files: number;
  extractedLinks: number;
  inferredLinks: number;
  relations: Record<string, number>;
  fileTypes: Record<string, number>;
}

export interface GraphSummary {
  workspaceId: string;
  workspaceName: string;
  graphPath: string | null;
  loaded: boolean;
  error?: string;
  freshness: FreshnessInfo;
  stats: GraphStats;
  communities: CommunitySummary[];
  gods: GodNodeInfo[];
  cycles: CycleInfo[];
  surprises: SurpriseInfo[];
  superGraphThresholdExceeded: boolean;
  defaultFocusNodeId?: string;
  availableLanguages?: FacetCount[];
  availableFolders?: FacetCount[];
  activeFilter?: { language?: string; folder?: string };
}

/** Compact node representation for Sigma WebGL macro pagination (< 450 KB pages). */
export interface CompactMacroNode {
  id: string;
  l: string;
  c: string;
  t: string;
  d: number;
  x: number;
  y: number;
  f?: string;
  s?: number;
  ext?: boolean;
}

export interface CompactMacroEdge {
  s: string;
  t: string;
  r: string;
  inf?: 1;
  w?: number;
}

export interface MacroPageRequest {
  workspaceId?: string;
  cursor?: string | null;
  limit?: number;
  communityIds?: string[];
  includeInferred?: boolean;
  includeRationale?: boolean;
  includeExternal?: boolean;
  search?: string;
  language?: string;
  folder?: string;
}

export interface MacroPageResult {
  mode: 'full' | 'supergraph';
  page: number;
  totalPages: number;
  nextCursor: string | null;
  nodes: CompactMacroNode[];
  edges: CompactMacroEdge[];
  totalNodes: number;
  totalEdges: number;
}

export type SubgraphMode = 'community' | 'ego' | 'blast' | 'path';

export interface SubgraphRequest {
  workspaceId?: string;
  mode: SubgraphMode;
  nodeId?: string;
  targetNodeId?: string;
  communityId?: string;
  depth?: number;
  relations?: string[];
  includeInferred?: boolean;
  maxNodes?: number;
  language?: string;
  folder?: string;
}

export type SubgraphNodeRole =
  | 'focus'
  | 'caller'
  | 'callee'
  | 'test'
  | 'affected'
  | 'member'
  | 'bridge';

export interface SubgraphNode {
  id: string;
  label: string;
  community: string;
  fileType: string;
  sourceFile?: string;
  sourceLocation?: string;
  degree: number;
  inDegree: number;
  outDegree: number;
  role: SubgraphNodeRole;
  hop: number;
  isExternal?: boolean;
}

export interface SubgraphEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  confidence: 'EXTRACTED' | 'INFERRED';
  sourceFile?: string;
  sourceLocation?: string;
  context?: string;
  weight: number;
}

export interface SubgraphResult {
  mode: SubgraphMode;
  focusId?: string;
  nodes: SubgraphNode[];
  edges: SubgraphEdge[];
  truncated: boolean;
  totalMatched: number;
}

export interface LinkedNodeRef {
  id: string;
  label: string;
  sourceFile?: string;
  sourceLocation?: string;
  confidence: string;
  context?: string;
}

export interface NodeDetail {
  id: string;
  label: string;
  community: string;
  communityLabel: string;
  fileType: string;
  sourceFile?: string;
  sourceLocation?: string;
  line?: number;
  degree: number;
  isExternal: boolean;
  isCallable: boolean;
  incoming: Record<string, LinkedNodeRef[]>;
  outgoing: Record<string, LinkedNodeRef[]>;
}

export interface SearchRequest {
  workspaceId?: string;
  query: string;
  communityId?: string;
  fileType?: string;
  limit?: number;
  language?: string;
  folder?: string;
}

export interface SearchHit {
  id: string;
  label: string;
  community: string;
  fileType: string;
  sourceFile?: string;
  sourceLocation?: string;
  degree: number;
  score: number;
}

export interface SearchResult {
  hits: SearchHit[];
  total: number;
}

export interface EditorOpenRequest {
  workspaceId?: string;
  sourceFile: string;
  line?: number;
}

export interface EditorOpenResult {
  opened: boolean;
  copiedLocation?: string;
  note?: string;
}

export type GraphSyncMode = 'update' | 'extract';

export interface GraphSyncRequest {
  workspaceId?: string;
  mode?: GraphSyncMode;
}

export interface GraphSyncResult {
  ok: boolean;
  mode: GraphSyncMode;
  durationMs: number;
  command: string;
  output?: string;
  error?: string;
  summary?: GraphSummary;
}

export interface ChatTarget {
  id: string;
  label: string;
  kind: 'agent' | 'terminal' | 'vscode-chat';
  agent?: string | null;
  state?: string;
}

export type ContextPacketKind =
  | 'node'
  | 'subgraph'
  | 'community'
  | 'cycle'
  | 'surprise'
  | 'pinned';

export type PromptTemplateId =
  | 'none'
  | 'explain'
  | 'refactor'
  | 'break-cycle'
  | 'tests'
  | 'trace';

export interface ContextPacketRequest {
  workspaceId?: string;
  kind: ContextPacketKind;
  nodeId?: string;
  nodeIds?: string[];
  targetNodeId?: string;
  communityId?: string;
  subgraphMode?: SubgraphMode;
  depth?: number;
  cycleFiles?: string[];
  surprise?: SurpriseInfo;
  promptTemplate?: PromptTemplateId;
  language?: string;
  folder?: string;
}

export interface ContextPacketResult {
  title: string;
  markdown: string;
  tokenEstimate: number;
  nodeCount: number;
  fileCount: number;
}

export interface ChatSendRequest {
  workspaceId?: string;
  targetId?: string;
  text: string;
  enter?: boolean;
}

export interface ChatSendResult {
  ok: boolean;
  delivery: 'terminal' | 'vscode-chat' | 'clipboard-fallback';
  targetLabel?: string;
  error?: string;
}

export interface AgentLaunchRequest {
  workspaceId?: string;
  agent: string;
  prompt: string;
}

export interface AgentLaunchResult {
  ok: boolean;
  terminalId?: string;
  error?: string;
}

export interface GraphNavigatePayload {
  workspaceId?: string;
  lens?: 'map' | 'dag' | 'radar';
  dagMode?: SubgraphMode;
  nodeId?: string;
  targetNodeId?: string;
  communityId?: string;
  language?: string | null;
  folder?: string | null;
  highlightIds?: string[];
  note?: string;
}

export interface GraphifyRpcMap {
  'workspaces.list': {
    input: Record<string, never>;
    output: WorkspaceInfo[];
  };
  'graph.summary': {
    input: {
      workspaceId?: string;
      rawGraphText?: string;
      rawAnalysisText?: string | null;
      language?: string;
      folder?: string;
    };
    output: GraphSummary;
  };
  'graph.macroPage': {
    input: MacroPageRequest;
    output: MacroPageResult;
  };
  'graph.subgraph': {
    input: SubgraphRequest;
    output: SubgraphResult;
  };
  'graph.nodeDetail': {
    input: { workspaceId?: string; id: string };
    output: NodeDetail | null;
  };
  'graph.search': {
    input: SearchRequest;
    output: SearchResult;
  };
  'graph.reload': {
    input: { workspaceId?: string };
    output: GraphSummary;
  };
  'graph.sync': {
    input: GraphSyncRequest;
    output: GraphSyncResult;
  };
  'context.build': {
    input: ContextPacketRequest;
    output: ContextPacketResult;
  };
  'chat.targets': {
    input: { workspaceId?: string };
    output: ChatTarget[];
  };
  'chat.send': {
    input: ChatSendRequest;
    output: ChatSendResult;
  };
  'agent.launch': {
    input: AgentLaunchRequest;
    output: AgentLaunchResult;
  };
  'graph.navigate': {
    input: GraphNavigatePayload;
    output: { ok: boolean };
  };
  'editor.open': {
    input: EditorOpenRequest;
    output: EditorOpenResult;
  };
}

export type GraphifyRpcMethod = keyof GraphifyRpcMap;

export type GraphifyHostEvent =
  | { type: 'graph.updated'; workspaceId: string; summary?: GraphSummary }
  | { type: 'cursor.focus'; workspaceId: string; sourceFile: string; line?: number; matchedNodeId?: string }
  | { type: 'graph.navigate'; payload: GraphNavigatePayload }
  | { type: 'theme.changed'; mode: 'dark' | 'light' };

export interface ExportPayload {
  filename: string;
  mimeType: string;
  content: string;
  encoding: 'utf8' | 'base64';
}

/** Result of HostBridge.saveExport. Cancel is not an error. */
export interface SaveExportResult {
  saved: boolean;
  cancelled?: boolean;
  error?: string;
}

export interface HostCapabilities {
  lineJump: boolean;
  cursorSync: boolean;
  workspaceSwitch: boolean;
  fileSave: boolean;
  chatSend?: boolean;
  agentLaunch?: boolean;
}

export interface HostBridge {
  hostKind: 'orca' | 'vscode' | 'dev';
  surface: 'panel' | 'editor';
  capabilities: HostCapabilities;
  request<K extends GraphifyRpcMethod>(
    method: K,
    input: GraphifyRpcMap[K]['input']
  ): Promise<GraphifyRpcMap[K]['output']>;
  onEvent(handler: (event: GraphifyHostEvent) => void): () => void;
  saveExport(payload: ExportPayload): Promise<SaveExportResult>;
  getInitialDocument?(): Promise<string | null>;
}

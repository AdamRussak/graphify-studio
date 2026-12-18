import type {
  AgentLaunchRequest,
  AgentLaunchResult,
  ChatSendRequest,
  ChatSendResult,
  ChatTarget,
  CommunitySummary,
  CompactMacroEdge,
  CompactMacroNode,
  ContextPacketRequest,
  ContextPacketResult,
  CycleInfo,
  EditorOpenResult,
  ExportPayload,
  SaveExportResult,
  GodNodeInfo,
  GraphNavigatePayload,
  GraphSummary,
  GraphifyHostEvent,
  GraphifyRpcMap,
  GraphifyRpcMethod,
  HostBridge,
  LinkedNodeRef,
  MacroPageRequest,
  MacroPageResult,
  NodeDetail,
  PromptTemplateId,
  RawGraphJson,
  SearchHit,
  SearchRequest,
  SearchResult,
  SubgraphEdge,
  SubgraphNode,
  SubgraphNodeRole,
  SubgraphRequest,
  SubgraphResult,
  SurpriseInfo,
  WorkspaceInfo
} from '@graphify-studio/protocol';

interface DevNode {
  id: string;
  label: string;
  community: string;
  fileType: string;
  sourceFile: string;
  sourceLocation: string;
  line: number;
  x: number;
  y: number;
  isCallable?: boolean;
  isExternal?: boolean;
}

interface DevEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  confidence: 'EXTRACTED' | 'INFERRED';
  weight: number;
  context?: string;
}

const COMMUNITY_META: Record<string, { label: string; color: string; cohesion: number }> = {
  '0': { label: 'C0: core/indexer', color: '#38bdf8', cohesion: 0.86 },
  '1': { label: 'C1: api/gateway', color: '#34d399', cohesion: 0.79 },
  '2': { label: 'C2: ui/renderers', color: '#a78bfa', cohesion: 0.82 },
  '3': { label: 'C3: tests/suite', color: '#f59e0b', cohesion: 0.91 }
};

const FIXTURE_NODES: DevNode[] = [
  { id: 'n_idx', label: 'GraphIndex', community: '0', fileType: 'code', sourceFile: 'src/core/index-engine.ts', sourceLocation: 'L132', line: 132, x: -240, y: -120, isCallable: true },
  { id: 'n_load', label: 'loadGraphifyFromDir', community: '0', fileType: 'code', sourceFile: 'src/core/loader.ts', sourceLocation: 'L82', line: 82, x: -320, y: -40, isCallable: true },
  { id: 'n_page', label: 'getMacroPage', community: '0', fileType: 'code', sourceFile: 'src/core/index-engine.ts', sourceLocation: 'L636', line: 636, x: -160, y: -30, isCallable: true },
  { id: 'n_cycle', label: 'detectFileCycles', community: '0', fileType: 'code', sourceFile: 'src/core/index-engine.ts', sourceLocation: 'L576', line: 576, x: -250, y: 60, isCallable: true },
  { id: 'n_gw', label: 'RpcRouter', community: '1', fileType: 'code', sourceFile: 'src/api/router.ts', sourceLocation: 'L24', line: 24, x: 180, y: -150, isCallable: true },
  { id: 'n_auth', label: 'verifyWorkspacePath', community: '1', fileType: 'code', sourceFile: 'src/api/security.ts', sourceLocation: 'L14', line: 14, x: 260, y: -70, isCallable: true },
  { id: 'n_watch', label: 'FileWatcher', community: '1', fileType: 'code', sourceFile: 'src/api/watcher.ts', sourceLocation: 'L41', line: 41, x: 140, y: -20, isCallable: true },
  { id: 'n_rat', label: 'PathSafetyNote', community: '1', fileType: 'rationale', sourceFile: 'DESIGN.md', sourceLocation: 'L45', line: 45, x: 280, y: 20 },
  { id: 'n_map', label: 'SigmaMapLens', community: '2', fileType: 'code', sourceFile: 'src/ui/SigmaMapLens.tsx', sourceLocation: 'L19', line: 19, x: -120, y: 210, isCallable: true },
  { id: 'n_dag', label: 'FlowDagLens', community: '2', fileType: 'code', sourceFile: 'src/ui/FlowDagLens.tsx', sourceLocation: 'L31', line: 31, x: -20, y: 260, isCallable: true },
  { id: 'n_radar', label: 'RadarLens', community: '2', fileType: 'code', sourceFile: 'src/ui/RadarLens.tsx', sourceLocation: 'L15', line: 15, x: 90, y: 210, isCallable: true },
  { id: 'n_ext', label: 'ELK', community: '2', fileType: 'code', sourceFile: 'node_modules/elkjs', sourceLocation: 'L1', line: 1, x: 10, y: 340, isExternal: true },
  { id: 'n_test1', label: 'testMacroPagination', community: '3', fileType: 'code', sourceFile: 'tests/core.test.ts', sourceLocation: 'L180', line: 180, x: -360, y: 180, isCallable: true },
  { id: 'n_test2', label: 'testRpcSecurity', community: '3', fileType: 'code', sourceFile: 'tests/router.test.ts', sourceLocation: 'L42', line: 42, x: 310, y: 170, isCallable: true }
];

const FIXTURE_EDGES: DevEdge[] = [
  { id: 'e1', source: 'n_idx', target: 'n_load', relation: 'calls', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e2', source: 'n_idx', target: 'n_page', relation: 'contains', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e3', source: 'n_idx', target: 'n_cycle', relation: 'calls', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e4', source: 'n_load', target: 'n_idx', relation: 'imports', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e5', source: 'n_gw', target: 'n_idx', relation: 'calls', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e6', source: 'n_gw', target: 'n_auth', relation: 'calls', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e7', source: 'n_auth', target: 'n_gw', relation: 'imports', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e8', source: 'n_watch', target: 'n_gw', relation: 'calls', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e9', source: 'n_gw', target: 'n_rat', relation: 'rationale_for', confidence: 'INFERRED', weight: 0.85, context: 'Path traversal guard enforcement' },
  { id: 'e10', source: 'n_map', target: 'n_page', relation: 'calls', confidence: 'INFERRED', weight: 0.9, context: 'Cursor pagination bridge' },
  { id: 'e11', source: 'n_dag', target: 'n_ext', relation: 'uses', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e12', source: 'n_radar', target: 'n_cycle', relation: 'reads', confidence: 'INFERRED', weight: 0.78, context: 'Cycle telemetry surface' },
  { id: 'e13', source: 'n_test1', target: 'n_page', relation: 'tests', confidence: 'EXTRACTED', weight: 1 },
  { id: 'e14', source: 'n_test2', target: 'n_auth', relation: 'tests', confidence: 'EXTRACTED', weight: 1 }
];

const WORKSPACES: WorkspaceInfo[] = [
  { id: 'dev-local', name: 'ai-agents (dev fixture)', path: '/workspace/ai-agents', branch: 'main', hasGraph: true },
  { id: 'dev-sample', name: 'sample-service', path: '/workspace/sample-service', branch: 'feat/dag', hasGraph: true }
];

const DEV_CHAT_TARGETS: ChatTarget[] = [
  { id: 'agent-claude-1', label: 'Claude Code (active)', kind: 'agent', agent: 'claude', state: 'idle' },
  { id: 'agent-cursor-1', label: 'Cursor Agent', kind: 'agent', agent: 'cursor', state: 'running' },
  { id: 'term-dev-1', label: 'Dev Terminal #1', kind: 'terminal', agent: null, state: 'ready' }
];

const TEMPLATE_PROMPTS: Record<Exclude<PromptTemplateId, 'none'>, string> = {
  explain: 'Explain how this code works, its responsibilities, and key dependencies based on the graph context below.',
  refactor: 'Propose a clean refactor that reduces coupling without breaking the callers and tests listed below.',
  'break-cycle': 'Break this circular dependency cleanly (e.g. extract shared types/interface or invert dependency) without changing runtime behavior.',
  tests: 'Write focused unit tests covering the target behavior, edge cases, and callers shown below.',
  trace: 'Trace the data and control flow across these symbols and identify any missing validation or brittle coupling.'
};

function computeDegrees(nodes: DevNode[], edges: DevEdge[]): Map<string, { inD: number; outD: number; total: number }> {
  const map = new Map<string, { inD: number; outD: number; total: number }>();
  for (const n of nodes) {
    map.set(n.id, { inD: 0, outD: 0, total: 0 });
  }
  for (const e of edges) {
    const s = map.get(e.source);
    const t = map.get(e.target);
    if (s) {
      s.outD += 1;
      s.total += 1;
    }
    if (t) {
      t.inD += 1;
      t.total += 1;
    }
  }
  return map;
}

function buildGraphFromRaw(raw: RawGraphJson): { nodes: DevNode[]; edges: DevEdge[] } {
  const nodes: DevNode[] = (raw.nodes ?? []).map((n, idx) => {
    const angle = (idx * 2.39996) % (Math.PI * 2);
    const radius = 60 + Math.sqrt(idx + 1) * 35;
    const matchLine = n.source_location?.match(/(\d+)/);
    return {
      id: n.id,
      label: n.label || n.id,
      community: n.community !== undefined && n.community !== null ? String(n.community) : '0',
      fileType: n.file_type || 'code',
      sourceFile: n.source_file || 'unknown',
      sourceLocation: n.source_location || 'L1',
      line: matchLine ? Number.parseInt(matchLine[1], 10) : 1,
      x: Math.round(Math.cos(angle) * radius),
      y: Math.round(Math.sin(angle) * radius),
      isCallable: Boolean(n._callable || n._callable_class),
      isExternal: Boolean(n.external)
    };
  });
  const idSet = new Set(nodes.map((n) => n.id));
  const edges: DevEdge[] = (raw.links ?? [])
    .filter((l) => idSet.has(l.source) && idSet.has(l.target))
    .map((l, idx) => ({
      id: `raw_e_${idx}`,
      source: l.source,
      target: l.target,
      relation: l.relation || 'related',
      confidence: l.confidence?.toUpperCase() === 'INFERRED' ? 'INFERRED' : 'EXTRACTED',
      weight: typeof l.weight === 'number' ? l.weight : 1,
      context: l.context
    }));
  return { nodes, edges };
}

export function createDevBridge(surface: 'panel' | 'editor' = 'panel'): HostBridge {
  let activeWorkspaceId = WORKSPACES[0].id;
  let activeNodes: DevNode[] = FIXTURE_NODES;
  let activeEdges: DevEdge[] = FIXTURE_EDGES;
  const listeners = new Set<(event: GraphifyHostEvent) => void>();

  const buildSummary = (workspaceId: string): GraphSummary => {
    const ws = WORKSPACES.find((w) => w.id === workspaceId) ?? WORKSPACES[0];
    const degrees = computeDegrees(activeNodes, activeEdges);
    const relations: Record<string, number> = {};
    const fileTypes: Record<string, number> = {};
    let extractedLinks = 0;
    let inferredLinks = 0;

    for (const n of activeNodes) {
      fileTypes[n.fileType] = (fileTypes[n.fileType] ?? 0) + 1;
    }
    for (const e of activeEdges) {
      relations[e.relation] = (relations[e.relation] ?? 0) + 1;
      if (e.confidence === 'INFERRED') inferredLinks += 1;
      else extractedLinks += 1;
    }

    const byComm = new Map<string, DevNode[]>();
    const filesSet = new Set<string>();
    for (const n of activeNodes) {
      filesSet.add(n.sourceFile);
      const arr = byComm.get(n.community) ?? [];
      arr.push(n);
      byComm.set(n.community, arr);
    }

    const communities: CommunitySummary[] = Array.from(byComm.entries()).map(([cid, members], idx) => {
      const meta = COMMUNITY_META[cid] ?? {
        label: `C${cid}: module`,
        color: ['#38bdf8', '#34d399', '#a78bfa', '#f59e0b', '#fb7185'][idx % 5],
        cohesion: 0.75
      };
      const commFiles = new Set(members.map((m) => m.sourceFile));
      const topNodes = [...members]
        .sort((a, b) => (degrees.get(b.id)?.total ?? 0) - (degrees.get(a.id)?.total ?? 0))
        .slice(0, 3)
        .map((m) => ({ id: m.id, label: m.label, degree: degrees.get(m.id)?.total ?? 0 }));
      return {
        id: cid,
        label: meta.label,
        nodeCount: members.length,
        fileCount: commFiles.size,
        cohesion: meta.cohesion,
        topNodes,
        color: meta.color
      };
    });

    const gods: GodNodeInfo[] = [...activeNodes]
      .sort((a, b) => (degrees.get(b.id)?.total ?? 0) - (degrees.get(a.id)?.total ?? 0))
      .slice(0, 6)
      .map((n) => ({
        id: n.id,
        label: n.label,
        degree: degrees.get(n.id)?.total ?? 0,
        community: n.community,
        sourceFile: n.sourceFile,
        sourceLocation: n.sourceLocation
      }));

    const cycles: CycleInfo[] = [
      { files: ['src/core/index-engine.ts', 'src/core/loader.ts', 'src/core/index-engine.ts'], length: 2 },
      { files: ['src/api/router.ts', 'src/api/security.ts', 'src/api/router.ts'], length: 2 }
    ];

    const surprises: SurpriseInfo[] = activeEdges
      .filter((e) => e.confidence === 'INFERRED')
      .map((e) => {
        const s = activeNodes.find((n) => n.id === e.source);
        const t = activeNodes.find((n) => n.id === e.target);
        return {
          source: s?.label ?? e.source,
          target: t?.label ?? e.target,
          sourceId: e.source,
          targetId: e.target,
          sourceFiles: [s?.sourceFile, t?.sourceFile].filter((v): v is string => Boolean(v)),
          relation: e.relation,
          confidence: e.confidence,
          why: e.context ?? 'Cross-community inferred semantic bridge'
        };
      });

    return {
      workspaceId: ws.id,
      workspaceName: ws.name,
      graphPath: `${ws.path}/graphify-out/graph.json`,
      loaded: true,
      freshness: {
        builtAtCommit: 'a1b2c3d4',
        headCommit: ws.id === 'dev-local' ? 'a1b2c3d4' : 'e5f60718',
        isStale: ws.id !== 'dev-local',
        graphifyVersion: '0.3.0',
        schemaVersion: '1.0'
      },
      stats: {
        nodes: activeNodes.length,
        links: activeEdges.length,
        communities: communities.length,
        files: filesSet.size,
        extractedLinks,
        inferredLinks,
        relations,
        fileTypes
      },
      communities,
      gods,
      cycles,
      surprises,
      superGraphThresholdExceeded: false
    };
  };

  const getMacroPage = (req: MacroPageRequest): MacroPageResult => {
    const degrees = computeDegrees(activeNodes, activeEdges);
    const commSet = req.communityIds?.length ? new Set(req.communityIds) : null;
    const includeInferred = req.includeInferred !== false;
    const includeRationale = req.includeRationale !== false;
    const includeExternal = req.includeExternal !== false;
    const query = req.search?.trim().toLowerCase() ?? '';

    const nodes = activeNodes.filter((n) => {
      if (commSet && !commSet.has(n.community)) return false;
      if (!includeRationale && n.fileType === 'rationale') return false;
      if (!includeExternal && n.isExternal) return false;
      if (query && !n.label.toLowerCase().includes(query) && !n.sourceFile.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
    const nodeIds = new Set(nodes.map((n) => n.id));
    const edges = activeEdges.filter((e) => {
      if (!includeInferred && e.confidence === 'INFERRED') return false;
      return nodeIds.has(e.source) && nodeIds.has(e.target);
    });

    const compactNodes: CompactMacroNode[] = nodes.map((n) => ({
      id: n.id,
      l: n.label,
      c: n.community,
      t: n.fileType,
      d: degrees.get(n.id)?.total ?? 1,
      x: n.x,
      y: n.y,
      f: n.sourceFile,
      s: n.line,
      ...(n.isExternal ? { ext: true } : {})
    }));

    const compactEdges: CompactMacroEdge[] = edges.map((e) => ({
      s: e.source,
      t: e.target,
      r: e.relation,
      ...(e.confidence === 'INFERRED' ? { inf: 1 as const } : {}),
      w: e.weight
    }));

    return {
      mode: 'full',
      page: 0,
      totalPages: 1,
      nextCursor: null,
      nodes: compactNodes,
      edges: compactEdges,
      totalNodes: compactNodes.length,
      totalEdges: compactEdges.length
    };
  };

  const getSubgraph = (req: SubgraphRequest): SubgraphResult => {
    const degrees = computeDegrees(activeNodes, activeEdges);
    const depth = Math.max(1, Math.min(req.depth ?? 2, 3));
    const includeInferred = req.includeInferred !== false;
    const relSet = req.relations?.length ? new Set(req.relations) : null;
    const allowedEdge = (e: DevEdge): boolean => {
      if (!includeInferred && e.confidence === 'INFERRED') return false;
      if (relSet && !relSet.has(e.relation)) return false;
      return true;
    };

    const roleMap = new Map<string, { role: SubgraphNodeRole; hop: number }>();
    if (req.mode === 'community') {
      const cid = req.communityId ?? '0';
      for (const n of activeNodes) {
        if (n.community === cid) roleMap.set(n.id, { role: 'member', hop: 0 });
      }
      for (const e of activeEdges) {
        if (!allowedEdge(e)) continue;
        if (roleMap.has(e.source) && !roleMap.has(e.target)) {
          roleMap.set(e.target, { role: 'bridge', hop: 1 });
        }
      }
    } else {
      const focusId = req.nodeId ?? activeNodes[0]?.id;
      if (!focusId) return { mode: req.mode, nodes: [], edges: [], truncated: false, totalMatched: 0 };
      roleMap.set(focusId, { role: 'focus', hop: 0 });

      if (req.mode === 'path' && req.targetNodeId) {
        const queue: string[][] = [[focusId]];
        const seen = new Set([focusId]);
        let found: string[] | null = null;
        while (queue.length > 0 && !found) {
          const path = queue.shift()!;
          const tail = path[path.length - 1];
          for (const e of activeEdges) {
            if (!allowedEdge(e)) continue;
            const next = e.source === tail ? e.target : e.target === tail ? e.source : null;
            if (!next || seen.has(next)) continue;
            const nextPath = [...path, next];
            if (next === req.targetNodeId) {
              found = nextPath;
              break;
            }
            seen.add(next);
            queue.push(nextPath);
          }
        }
        const chosen = found ?? [focusId, req.targetNodeId];
        chosen.forEach((id, idx) => {
          roleMap.set(id, {
            role: idx === 0 ? 'focus' : idx === chosen.length - 1 ? 'callee' : 'bridge',
            hop: idx
          });
        });
      } else {
        const revQueue: Array<{ id: string; hop: number }> = [{ id: focusId, hop: 0 }];
        const revSeen = new Set([focusId]);
        while (revQueue.length > 0) {
          const cur = revQueue.shift()!;
          if (cur.hop >= depth) continue;
          for (const e of activeEdges) {
            if (!allowedEdge(e) || e.target !== cur.id || revSeen.has(e.source)) continue;
            revSeen.add(e.source);
            const srcNode = activeNodes.find((n) => n.id === e.source);
            const role: SubgraphNodeRole =
              req.mode === 'blast'
                ? 'affected'
                : srcNode?.sourceFile.includes('test')
                  ? 'test'
                  : 'caller';
            roleMap.set(e.source, { role, hop: cur.hop + 1 });
            revQueue.push({ id: e.source, hop: cur.hop + 1 });
          }
        }

        if (req.mode === 'ego') {
          const fwdQueue: Array<{ id: string; hop: number }> = [{ id: focusId, hop: 0 }];
          const fwdSeen = new Set([focusId]);
          while (fwdQueue.length > 0) {
            const cur = fwdQueue.shift()!;
            if (cur.hop >= depth) continue;
            for (const e of activeEdges) {
              if (!allowedEdge(e) || e.source !== cur.id || fwdSeen.has(e.target)) continue;
              fwdSeen.add(e.target);
              const dstNode = activeNodes.find((n) => n.id === e.target);
              const role: SubgraphNodeRole = dstNode?.sourceFile.includes('test') ? 'test' : 'callee';
              if (!roleMap.has(e.target)) roleMap.set(e.target, { role, hop: cur.hop + 1 });
              fwdQueue.push({ id: e.target, hop: cur.hop + 1 });
            }
          }
        }
      }
    }

    const outNodes: SubgraphNode[] = [];
    for (const [id, meta] of roleMap.entries()) {
      const n = activeNodes.find((item) => item.id === id);
      if (!n) continue;
      const deg = degrees.get(n.id) ?? { inD: 0, outD: 0, total: 0 };
      outNodes.push({
        id: n.id,
        label: n.label,
        community: n.community,
        fileType: n.fileType,
        sourceFile: n.sourceFile,
        sourceLocation: n.sourceLocation,
        degree: deg.total,
        inDegree: deg.inD,
        outDegree: deg.outD,
        role: meta.role,
        hop: meta.hop,
        isExternal: n.isExternal
      });
    }

    const outEdges: SubgraphEdge[] = activeEdges
      .filter((e) => allowedEdge(e) && roleMap.has(e.source) && roleMap.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        relation: e.relation,
        confidence: e.confidence,
        weight: e.weight,
        context: e.context
      }));

    return {
      mode: req.mode,
      focusId: req.mode === 'community' ? undefined : req.nodeId ?? activeNodes[0]?.id,
      nodes: outNodes,
      edges: outEdges,
      truncated: false,
      totalMatched: outNodes.length
    };
  };

  const getNodeDetail = (id: string): NodeDetail | null => {
    const n = activeNodes.find((item) => item.id === id);
    if (!n) return null;
    const degrees = computeDegrees(activeNodes, activeEdges);
    const incoming: Record<string, LinkedNodeRef[]> = {};
    const outgoing: Record<string, LinkedNodeRef[]> = {};

    for (const e of activeEdges) {
      if (e.target === n.id) {
        const peer = activeNodes.find((p) => p.id === e.source);
        if (peer) {
          const list = incoming[e.relation] ?? [];
          list.push({
            id: peer.id,
            label: peer.label,
            sourceFile: peer.sourceFile,
            sourceLocation: peer.sourceLocation,
            confidence: e.confidence,
            context: e.context
          });
          incoming[e.relation] = list;
        }
      }
      if (e.source === n.id) {
        const peer = activeNodes.find((p) => p.id === e.target);
        if (peer) {
          const list = outgoing[e.relation] ?? [];
          list.push({
            id: peer.id,
            label: peer.label,
            sourceFile: peer.sourceFile,
            sourceLocation: peer.sourceLocation,
            confidence: e.confidence,
            context: e.context
          });
          outgoing[e.relation] = list;
        }
      }
    }

    return {
      id: n.id,
      label: n.label,
      community: n.community,
      communityLabel: COMMUNITY_META[n.community]?.label ?? `Community ${n.community}`,
      fileType: n.fileType,
      sourceFile: n.sourceFile,
      sourceLocation: n.sourceLocation,
      line: n.line,
      degree: degrees.get(n.id)?.total ?? 0,
      isExternal: Boolean(n.isExternal),
      isCallable: Boolean(n.isCallable),
      incoming,
      outgoing
    };
  };

  const search = (req: SearchRequest): SearchResult => {
    const degrees = computeDegrees(activeNodes, activeEdges);
    const q = (req.query ?? '').trim().toLowerCase();
    const limit = Math.max(1, Math.min(req.limit ?? 20, 100));
    const hits: SearchHit[] = [];
    for (const n of activeNodes) {
      if (req.communityId && n.community !== req.communityId) continue;
      if (req.fileType && n.fileType !== req.fileType) continue;
      const deg = degrees.get(n.id)?.total ?? 0;
      let score = 0;
      if (!q) score = deg;
      else if (n.label.toLowerCase() === q) score = 1000 + deg;
      else if (n.label.toLowerCase().startsWith(q)) score = 500 + deg;
      else if (n.label.toLowerCase().includes(q)) score = 200 + deg;
      else if (n.sourceFile.toLowerCase().includes(q)) score = 100 + deg;
      else continue;
      hits.push({
        id: n.id,
        label: n.label,
        community: n.community,
        fileType: n.fileType,
        sourceFile: n.sourceFile,
        sourceLocation: n.sourceLocation,
        degree: deg,
        score
      });
    }
    hits.sort((a, b) => b.score - a.score);
    return { hits: hits.slice(0, limit), total: hits.length };
  };

  const buildDevContextPacket = (req: ContextPacketRequest): ContextPacketResult => {
    const summary = buildSummary(req.workspaceId ?? activeWorkspaceId);
    const scopeParts = [summary.workspaceName];
    if (req.language) scopeParts.push(`lang=${req.language}`);
    if (req.folder) scopeParts.push(`folder=${req.folder}/`);
    const scope = scopeParts.join(' · ');

    let title = 'Graphify Context';
    const lines: string[] = [];
    let nodeCount = 0;
    const files = new Set<string>();

    if (req.kind === 'node') {
      const targetId = req.nodeId ?? summary.gods[0]?.id ?? activeNodes[0]?.id;
      const detail = targetId ? getNodeDetail(targetId) : null;
      if (!detail) {
        return {
          title: 'Node Not Found',
          markdown: `## Graphify Context\n- Scope: \`${scope}\`\n- No matching symbol found.`,
          tokenEstimate: 16,
          nodeCount: 0,
          fileCount: 0
        };
      }
      title = `Symbol: ${detail.label}`;
      nodeCount = 1;
      if (detail.sourceFile) files.add(detail.sourceFile);
      lines.push(`## Graphify Context: \`${detail.label}\``);
      lines.push(`- **Target:** \`${detail.sourceFile ?? 'external'}${detail.sourceLocation ? `:${detail.sourceLocation}` : ''}\` (${detail.communityLabel}, deg ${detail.degree})`);
      lines.push(`- **Scope:** ${scope}`);

      const inc = Object.entries(detail.incoming).flatMap(([rel, refs]) => refs.map((ref) => ({ rel, ref })));
      const out = Object.entries(detail.outgoing).flatMap(([rel, refs]) => refs.map((ref) => ({ rel, ref })));
      for (const item of [...inc, ...out]) {
        nodeCount += 1;
        if (item.ref.sourceFile) files.add(item.ref.sourceFile);
      }
      if (inc.length > 0) {
        lines.push(`- **Incoming (${inc.length}, showing up to 15):**`);
        for (const item of inc.slice(0, 15)) {
          lines.push(`  - \`${item.ref.label}\` (\`${item.ref.sourceFile ?? 'external'}\`) — ${item.rel} (${item.ref.confidence})`);
        }
      }
      if (out.length > 0) {
        lines.push(`- **Outgoing (${out.length}, showing up to 15):**`);
        for (const item of out.slice(0, 15)) {
          lines.push(`  - \`${item.ref.label}\` (\`${item.ref.sourceFile ?? 'external'}\`) — ${item.rel} (${item.ref.confidence})`);
        }
      }
    } else if (req.kind === 'subgraph') {
      const subMode = req.subgraphMode ?? 'ego';
      const sub = getSubgraph({
        workspaceId: req.workspaceId,
        mode: subMode,
        nodeId: req.nodeId,
        targetNodeId: req.targetNodeId,
        communityId: req.communityId,
        depth: req.depth ?? 2
      });
      const focus = sub.nodes.find((n) => n.id === sub.focusId) ?? sub.nodes[0];
      title = `${subMode.toUpperCase()}: ${focus?.label ?? 'Subgraph'}`;
      nodeCount = sub.nodes.length;
      for (const n of sub.nodes) {
        if (n.sourceFile) files.add(n.sourceFile);
      }
      lines.push(`## Graphify Context: ${subMode.toUpperCase()} for \`${focus?.label ?? 'Subgraph'}\``);
      lines.push(`- **Scope:** ${scope} · depth ${req.depth ?? 2} · ${sub.nodes.length} nodes · ${sub.edges.length} edges`);
      for (const n of sub.nodes.slice(0, 20)) {
        lines.push(`  - \`${n.label}\` (\`${n.sourceFile ?? 'external'}\`) — ${n.role} (hop ${n.hop})`);
      }
    } else if (req.kind === 'community') {
      const comm = summary.communities.find((c) => c.id === req.communityId) ?? summary.communities[0];
      const sub = getSubgraph({ mode: 'community', communityId: comm?.id });
      title = comm ? `Community: ${comm.label}` : 'Community';
      nodeCount = sub.nodes.length;
      for (const n of sub.nodes) {
        if (n.sourceFile) files.add(n.sourceFile);
      }
      lines.push(`## Graphify Context: ${title}`);
      if (comm) {
        lines.push(`- **Metrics:** ${comm.nodeCount} nodes · ${comm.fileCount} files · cohesion ${Math.round(comm.cohesion * 100)}%`);
      }
      lines.push(`- **Scope:** ${scope}`);
      for (const n of sub.nodes.slice(0, 16)) {
        lines.push(`  - \`${n.label}\` (\`${n.sourceFile ?? 'external'}\`) — ${n.role}, deg ${n.degree}`);
      }
    } else if (req.kind === 'cycle') {
      const cycleFiles = req.cycleFiles ?? [];
      title = `Import Cycle (${Math.max(0, cycleFiles.length - 1)} hops)`;
      lines.push(`## Graphify Context: Circular Import (${cycleFiles.join(' -> ')})`);
      lines.push(`- **Scope:** ${scope}`);
      for (const file of Array.from(new Set(cycleFiles))) {
        files.add(file);
        const matches = activeNodes.filter((n) => n.sourceFile === file);
        nodeCount += matches.length;
        lines.push(`- **\`${file}\`**: ${matches.length > 0 ? matches.map((m) => `\`${m.label}\``).join(', ') : 'module file'}`);
      }
    } else if (req.kind === 'surprise') {
      const s = req.surprise;
      title = s ? `Surprise: ${s.source} -> ${s.target}` : 'Inferred Surprise';
      lines.push(`## Graphify Context: Inferred Bridge`);
      lines.push(`- **Scope:** ${scope}`);
      if (s) {
        nodeCount = 2;
        for (const f of s.sourceFiles) files.add(f);
        lines.push(`- **Edge:** \`${s.source}\` --[${s.relation}]--> \`${s.target}\` (${s.confidence})`);
        if (s.sourceFiles.length > 0) {
          lines.push(`- **Files:** ${s.sourceFiles.map((f) => `\`${f}\``).join(', ')}`);
        }
        lines.push(`- **Why flagged:** ${s.why}`);
      }
    } else if (req.kind === 'pinned') {
      const ids = Array.from(new Set(req.nodeIds ?? []));
      title = `Pinned Basket (${ids.length} symbols)`;
      lines.push(`## Graphify Context: Pinned Symbols (${ids.length})`);
      lines.push(`- **Scope:** ${scope}`);
      const details = ids
        .map((id) => getNodeDetail(id))
        .filter((d): d is NodeDetail => d !== null);
      nodeCount = details.length;
      for (const d of details) {
        if (d.sourceFile) files.add(d.sourceFile);
        lines.push(`- \`${d.label}\` (\`${d.sourceFile ?? 'external'}\`) — ${d.communityLabel}, deg ${d.degree}`);
      }
      if (details.length >= 2) {
        lines.push(`- **Connecting Paths:**`);
        for (let i = 0; i < Math.min(details.length - 1, 4); i += 1) {
          const a = details[i];
          const b = details[i + 1];
          const pathSub = getSubgraph({ mode: 'path', nodeId: a.id, targetNodeId: b.id });
          for (const n of pathSub.nodes) {
            if (n.sourceFile) files.add(n.sourceFile);
          }
          const chain = pathSub.nodes.map((n) => `\`${n.label}\``).join(' -> ');
          lines.push(`  - \`${a.label}\` ↔ \`${b.label}\`: ${chain || 'no direct path within graph'}`);
        }
      }
    }

    const body = lines.join('\n');
    const tpl = req.promptTemplate;
    const prefix = tpl && tpl !== 'none' ? TEMPLATE_PROMPTS[tpl] : undefined;
    const markdown = prefix ? `${prefix}\n\n${body}` : body;
    return {
      title,
      markdown,
      tokenEstimate: Math.max(1, Math.ceil(markdown.length / 4)),
      nodeCount,
      fileCount: files.size
    };
  };

  return {
    hostKind: 'dev',
    surface,
    capabilities: {
      lineJump: false,
      cursorSync: false,
      workspaceSwitch: true,
      fileSave: true,
      chatSend: true,
      agentLaunch: true
    },
    async request<K extends GraphifyRpcMethod>(
      method: K,
      input: GraphifyRpcMap[K]['input']
    ): Promise<GraphifyRpcMap[K]['output']> {
      switch (method) {
        case 'workspaces.list':
          return WORKSPACES as GraphifyRpcMap[K]['output'];
        case 'graph.summary': {
          const inp = input as GraphifyRpcMap['graph.summary']['input'];
          if (inp.rawGraphText) {
            try {
              const parsed = JSON.parse(inp.rawGraphText) as RawGraphJson;
              if (Array.isArray(parsed.nodes) && Array.isArray(parsed.links)) {
                const rebuilt = buildGraphFromRaw(parsed);
                activeNodes = rebuilt.nodes;
                activeEdges = rebuilt.edges;
              }
            } catch {
              return {
                ...buildSummary(inp.workspaceId ?? activeWorkspaceId),
                loaded: false,
                error: 'Invalid raw graph JSON'
              } as GraphifyRpcMap[K]['output'];
            }
          }
          if (inp.workspaceId) activeWorkspaceId = inp.workspaceId;
          return buildSummary(activeWorkspaceId) as GraphifyRpcMap[K]['output'];
        }
        case 'graph.macroPage':
          return getMacroPage(input as MacroPageRequest) as GraphifyRpcMap[K]['output'];
        case 'graph.subgraph':
          return getSubgraph(input as SubgraphRequest) as GraphifyRpcMap[K]['output'];
        case 'graph.nodeDetail': {
          const inp = input as GraphifyRpcMap['graph.nodeDetail']['input'];
          return getNodeDetail(inp.id) as GraphifyRpcMap[K]['output'];
        }
        case 'graph.search':
          return search(input as SearchRequest) as GraphifyRpcMap[K]['output'];
        case 'graph.reload': {
          const inp = input as GraphifyRpcMap['graph.reload']['input'];
          if (inp.workspaceId) activeWorkspaceId = inp.workspaceId;
          return buildSummary(activeWorkspaceId) as GraphifyRpcMap[K]['output'];
        }
        case 'graph.sync': {
          const inp = input as GraphifyRpcMap['graph.sync']['input'];
          if (inp.workspaceId) activeWorkspaceId = inp.workspaceId;
          const mode = inp.mode === 'extract' ? 'extract' : 'update';
          const summary = buildSummary(activeWorkspaceId);
          return {
            ok: true,
            mode,
            durationMs: 12,
            command: mode === 'extract' ? 'graphify extract . --code-only' : 'graphify update .',
            output: 'Dev preview sync completed.',
            summary
          } as GraphifyRpcMap[K]['output'];
        }
        case 'context.build':
          return buildDevContextPacket(input as ContextPacketRequest) as GraphifyRpcMap[K]['output'];
        case 'chat.targets':
          return DEV_CHAT_TARGETS as GraphifyRpcMap[K]['output'];
        case 'chat.send': {
          const inp = input as ChatSendRequest;
          const target = DEV_CHAT_TARGETS.find((t) => t.id === inp.targetId) ?? DEV_CHAT_TARGETS[0];
          const res: ChatSendResult = {
            ok: true,
            delivery: 'terminal',
            targetLabel: target?.label ?? 'Dev Terminal #1'
          };
          return res as GraphifyRpcMap[K]['output'];
        }
        case 'agent.launch': {
          const _inp = input as AgentLaunchRequest;
          const res: AgentLaunchResult = {
            ok: Boolean(_inp.agent),
            terminalId: 'term-dev-1'
          };
          return res as GraphifyRpcMap[K]['output'];
        }
        case 'graph.navigate': {
          const payload = input as GraphNavigatePayload;
          for (const listener of listeners) {
            listener({ type: 'graph.navigate', payload });
          }
          return { ok: true } as GraphifyRpcMap[K]['output'];
        }
        case 'editor.open': {
          const inp = input as GraphifyRpcMap['editor.open']['input'];
          const loc = inp.line ? `${inp.sourceFile}:${inp.line}` : inp.sourceFile;
          const res: EditorOpenResult = {
            opened: false,
            copiedLocation: loc,
            note: `Dev preview: ${loc} (line jump available in VS Code host)`
          };
          return res as GraphifyRpcMap[K]['output'];
        }
      }
    },
    onEvent(handler: (event: GraphifyHostEvent) => void): () => void {
      listeners.add(handler);
      return () => {
        listeners.delete(handler);
      };
    },
    async saveExport(payload: ExportPayload): Promise<SaveExportResult> {
      if (typeof document !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const blob =
          payload.encoding === 'base64'
            ? new Blob([Uint8Array.from(atob(payload.content), (c) => c.charCodeAt(0))], {
                type: payload.mimeType
              })
            : new Blob([payload.content], { type: payload.mimeType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = payload.filename;
        link.click();
        URL.revokeObjectURL(url);
      }
      return { saved: true };
    },
    async getInitialDocument(): Promise<string | null> {
      return null;
    }
  };
}

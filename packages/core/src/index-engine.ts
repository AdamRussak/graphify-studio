import Graph from 'graphology';
import forceAtlas2 from 'graphology-layout-forceatlas2';
import { bidirectional } from 'graphology-shortest-path';
import type {
  CommunitySummary,
  CompactMacroEdge,
  CompactMacroNode,
  CycleInfo,
  FacetCount,
  GodNodeInfo,
  GraphSummary,
  LinkedNodeRef,
  MacroPageRequest,
  MacroPageResult,
  NodeDetail,
  RawAnalysisJson,
  RawGraphJson,
  RawGraphLink,
  RawGraphNode,
  SearchHit,
  SearchRequest,
  SearchResult,
  SubgraphEdge,
  SubgraphNode,
  SubgraphNodeRole,
  SubgraphRequest,
  SubgraphResult,
  SurpriseInfo
} from '@graphify-studio/protocol';
import { loadGraphifyFromDir, parseGraphifyJson, parseSourceLine } from './loader.js';

const COMMUNITY_PALETTE = [
  '#38bdf8',
  '#34d399',
  '#f59e0b',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
  '#fb923c',
  '#60a5fa',
  '#c084fc',
  '#4ade80',
  '#f472b6',
  '#facc15',
  '#818cf8',
  '#22d3ee',
  '#e879f9',
  '#a3e635'
];

const MAX_PAGE_BYTES = 440_000;
const SUPERGRAPH_NODE_THRESHOLD = 5000;
const textEncoder = new TextEncoder();

export interface IndexedNode {
  id: string;
  label: string;
  normLabel: string;
  community: string;
  fileType: string;
  language: string;
  topFolder?: string;
  sourceFile?: string;
  sourceLocation?: string;
  line?: number;
  isExternal: boolean;
  isCallable: boolean;
  inDegree: number;
  outDegree: number;
  degree: number;
  x: number;
  y: number;
}

export interface IndexedEdge {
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

export interface GraphIndexOptions {
  workspaceId: string;
  workspaceName: string;
  graphPath: string | null;
  headCommit?: string | null;
  error?: string;
}

function hslToHex(hueDeg: number, satPct: number, lightPct: number): string {
  const h = ((hueDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(1, satPct / 100));
  const l = Math.max(0, Math.min(1, lightPct / 100));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const toHex = (v: number): string =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function communityColor(communityId: string, index: number): string {
  if (index < COMMUNITY_PALETTE.length) {
    return COMMUNITY_PALETTE[index];
  }
  let hash = 0;
  for (let i = 0; i < communityId.length; i += 1) {
    hash = (hash * 31 + communityId.charCodeAt(i)) >>> 0;
  }
  // Golden-angle offset combined with id hash ensures Sigma WebGL gets crisp, distinct #hex colors
  const hue = (Math.round((index - COMMUNITY_PALETTE.length) * 137.508) + (hash % 47)) % 360;
  return hslToHex(hue, 72, 60);
}

function normalizeConfidence(raw?: string): 'EXTRACTED' | 'INFERRED' {
  return raw?.toUpperCase() === 'INFERRED' ? 'INFERRED' : 'EXTRACTED';
}

function normalizePath(p?: string): string {
  if (!p) return '';
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

function isTestFile(sourceFile?: string): boolean {
  if (!sourceFile) return false;
  const lower = sourceFile.toLowerCase();
  return (
    lower.includes('/tests/') ||
    lower.includes('/test/') ||
    lower.endsWith('_test.py') ||
    lower.endsWith('.test.ts') ||
    lower.endsWith('.test.tsx') ||
    lower.endsWith('.spec.ts') ||
    lower.endsWith('.spec.tsx') ||
    /(^|\/)test_[^/]+\.py$/.test(lower)
  );
}

function byteLength(obj: unknown): number {
  return textEncoder.encode(JSON.stringify(obj)).length;
}

const LANGUAGE_LABELS: Record<string, string> = {
  python: 'Python',
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  go: 'Go',
  rust: 'Rust',
  java: 'Java/Kotlin',
  dart: 'Dart',
  shell: 'Shell',
  config: 'Config/Docs',
  other: 'Other'
};

export function detectLanguage(sourceFile?: string): string {
  if (!sourceFile) return 'other';
  const dot = sourceFile.lastIndexOf('.');
  if (dot < 0) return 'other';
  const ext = sourceFile.slice(dot).toLowerCase();
  if (ext === '.py' || ext === '.pyw' || ext === '.pyi') return 'python';
  if (ext === '.ts' || ext === '.tsx' || ext === '.mts' || ext === '.cts') return 'typescript';
  if (ext === '.js' || ext === '.jsx' || ext === '.mjs' || ext === '.cjs') return 'javascript';
  if (ext === '.go') return 'go';
  if (ext === '.rs') return 'rust';
  if (ext === '.java' || ext === '.kt' || ext === '.kts') return 'java';
  if (ext === '.dart') return 'dart';
  if (ext === '.sh' || ext === '.bash' || ext === '.zsh') return 'shell';
  if (
    ext === '.yaml' ||
    ext === '.yml' ||
    ext === '.json' ||
    ext === '.toml' ||
    ext === '.md' ||
    ext === '.mdx' ||
    ext === '.xml' ||
    ext === '.ini' ||
    ext === '.cfg'
  ) {
    return 'config';
  }
  return 'other';
}

export function detectTopFolder(sourceFile?: string): string | undefined {
  if (!sourceFile) return undefined;
  const slash = sourceFile.indexOf('/');
  return slash > 0 ? sourceFile.slice(0, slash) : '(root)';
}

function matchesFacet(node: IndexedNode, language?: string, folder?: string): boolean {
  if (language && node.language !== language) return false;
  if (folder && node.topFolder !== folder) return false;
  return true;
}

function pickDefaultFocusNodeId(nodes: IndexedNode[]): string | undefined {
  if (nodes.length === 0) return undefined;
  const bestIn = (candidates: IndexedNode[]): IndexedNode | undefined => {
    let best: IndexedNode | undefined;
    for (const n of candidates) {
      if (!best || n.degree > best.degree) best = n;
    }
    return best;
  };

  const primary = bestIn(
    nodes.filter(
      (n) =>
        n.fileType === 'code' &&
        n.language !== 'config' &&
        !n.isExternal &&
        n.sourceFile !== 'package.json' &&
        !(n.sourceFile && n.sourceFile.startsWith('.'))
    )
  );
  if (primary) return primary.id;

  const codeFallback = bestIn(nodes.filter((n) => n.fileType === 'code' && !n.isExternal));
  if (codeFallback) return codeFallback.id;

  return bestIn(nodes)?.id;
}

export class GraphIndex {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly graphPath: string | null;
  readonly headCommit: string | null;
  readonly error?: string;
  readonly loaded: boolean;

  private readonly builtAtCommit: string | null;
  private readonly graphifyVersion: string | null;
  private readonly schemaVersion: string | null;

  private readonly nodes: IndexedNode[] = [];
  private readonly edges: IndexedEdge[] = [];
  private readonly nodesById = new Map<string, IndexedNode>();
  private readonly outgoingById = new Map<string, IndexedEdge[]>();
  private readonly incomingById = new Map<string, IndexedEdge[]>();
  private readonly nodesByFile = new Map<string, IndexedNode[]>();
  private readonly nodesByCommunity = new Map<string, IndexedNode[]>();
  private readonly communityLabels = new Map<string, string>();
  private readonly graphifyCommunityNames = new Map<string, string>();
  private readonly communityColors = new Map<string, string>();

  private readonly rawAnalysisRef: RawAnalysisJson | null;
  private readonly availableLanguages: FacetCount[] = [];
  private readonly availableFolders: FacetCount[] = [];
  private readonly summaryCache: GraphSummary;

  constructor(
    rawGraph: RawGraphJson | null,
    rawAnalysis: RawAnalysisJson | null,
    options: GraphIndexOptions
  ) {
    this.workspaceId = options.workspaceId;
    this.workspaceName = options.workspaceName;
    this.graphPath = options.graphPath;
    this.headCommit = options.headCommit ?? null;
    this.error = options.error;
    this.loaded = Boolean(rawGraph && !options.error);
    this.rawAnalysisRef = rawAnalysis;

    this.builtAtCommit = rawGraph?.built_at_commit ?? null;
    this.graphifyVersion = rawGraph?.graph?.graphify_version ?? null;
    this.schemaVersion = rawGraph?.graph?.schema_version ?? null;

    if (!rawGraph) {
      this.summaryCache = this.buildEmptySummary();
      return;
    }

    this.ingest(rawGraph, rawAnalysis);
    this.computeFacets();
    this.computeMacroLayout();
    this.summaryCache = this.buildSummary(rawAnalysis);
  }

  static fromDirectory(
    repoDir: string,
    workspaceId: string,
    workspaceName: string,
    relativeGraphPath = 'graphify-out/graph.json'
  ): GraphIndex {
    const loaded = loadGraphifyFromDir(repoDir, relativeGraphPath);
    return new GraphIndex(loaded.rawGraph, loaded.rawAnalysis, {
      workspaceId,
      workspaceName,
      graphPath: loaded.graphPath,
      headCommit: loaded.headCommit,
      error: loaded.error
    });
  }

  static fromRawText(
    rawGraphText: string,
    rawAnalysisText: string | null,
    options: GraphIndexOptions
  ): GraphIndex {
    const parsed = parseGraphifyJson(rawGraphText, rawAnalysisText);
    return new GraphIndex(parsed.rawGraph, parsed.rawAnalysis, {
      ...options,
      error: parsed.error ?? options.error
    });
  }

  private buildEmptySummary(): GraphSummary {
    return {
      workspaceId: this.workspaceId,
      workspaceName: this.workspaceName,
      graphPath: this.graphPath,
      loaded: false,
      error: this.error ?? 'Graph not loaded',
      freshness: {
        builtAtCommit: this.builtAtCommit,
        headCommit: this.headCommit,
        isStale: false,
        graphifyVersion: this.graphifyVersion,
        schemaVersion: this.schemaVersion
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
      superGraphThresholdExceeded: false,
      availableLanguages: [],
      availableFolders: []
    };
  }

  private ingest(rawGraph: RawGraphJson, rawAnalysis: RawAnalysisJson | null): void {
    const rawNodes: RawGraphNode[] = rawGraph.nodes ?? [];
    for (const rn of rawNodes) {
      if (!rn || typeof rn.id !== 'string') continue;
      if (this.nodesById.has(rn.id)) continue;
      const community = rn.community !== undefined && rn.community !== null ? String(rn.community) : 'unassigned';
      const sourceFile = rn.source_file ? normalizePath(rn.source_file) : undefined;
      if (
        typeof rn.community_name === 'string' &&
        rn.community_name.trim() &&
        !this.graphifyCommunityNames.has(community)
      ) {
        this.graphifyCommunityNames.set(community, rn.community_name.trim());
      }
      const indexed: IndexedNode = {
        id: rn.id,
        label: rn.label || rn.id,
        normLabel: (rn.norm_label || rn.label || rn.id).toLowerCase(),
        community,
        fileType: rn.file_type || 'code',
        language: detectLanguage(sourceFile),
        topFolder: detectTopFolder(sourceFile),
        sourceFile,
        sourceLocation: rn.source_location,
        line: parseSourceLine(rn.source_location),
        isExternal: Boolean(rn.external),
        isCallable: Boolean(rn._callable || rn._callable_class),
        inDegree: 0,
        outDegree: 0,
        degree: 0,
        x: 0,
        y: 0
      };
      this.nodes.push(indexed);
      this.nodesById.set(indexed.id, indexed);
      this.outgoingById.set(indexed.id, []);
      this.incomingById.set(indexed.id, []);

      if (sourceFile) {
        const list = this.nodesByFile.get(sourceFile) ?? [];
        list.push(indexed);
        this.nodesByFile.set(sourceFile, list);
      }

      const commList = this.nodesByCommunity.get(community) ?? [];
      commList.push(indexed);
      this.nodesByCommunity.set(community, commList);
    }

    const rawLinks: RawGraphLink[] = rawGraph.links ?? [];
    let edgeSeq = 0;
    for (const rl of rawLinks) {
      if (!rl || !this.nodesById.has(rl.source) || !this.nodesById.has(rl.target)) continue;
      const edge: IndexedEdge = {
        id: `e${edgeSeq++}`,
        source: rl.source,
        target: rl.target,
        relation: rl.relation || 'related',
        confidence: normalizeConfidence(rl.confidence),
        sourceFile: rl.source_file ? normalizePath(rl.source_file) : undefined,
        sourceLocation: rl.source_location,
        context: rl.context,
        weight: typeof rl.weight === 'number' && Number.isFinite(rl.weight) ? rl.weight : 1
      };
      this.edges.push(edge);
      this.outgoingById.get(edge.source)?.push(edge);
      this.incomingById.get(edge.target)?.push(edge);
      const sNode = this.nodesById.get(edge.source)!;
      const tNode = this.nodesById.get(edge.target)!;
      sNode.outDegree += 1;
      sNode.degree += 1;
      tNode.inDegree += 1;
      tNode.degree += 1;
    }

    // Assign deterministic community colors and derive readable labels
    const commKeys = Array.from(this.nodesByCommunity.keys()).sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return a.localeCompare(b);
    });

    commKeys.forEach((cid, idx) => {
      this.communityColors.set(cid, communityColor(cid, idx));
      const members = this.nodesByCommunity.get(cid) ?? [];
      this.communityLabels.set(cid, this.deriveCommunityLabel(cid, members, rawAnalysis));
    });
  }

  private computeFacets(): void {
    const langCounts = new Map<string, number>();
    const folderCounts = new Map<string, number>();
    for (const n of this.nodes) {
      langCounts.set(n.language, (langCounts.get(n.language) ?? 0) + 1);
      if (n.topFolder) {
        folderCounts.set(n.topFolder, (folderCounts.get(n.topFolder) ?? 0) + 1);
      }
    }

    this.availableLanguages.splice(
      0,
      this.availableLanguages.length,
      ...Array.from(langCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([id, count]) => ({
          id,
          label: LANGUAGE_LABELS[id] ?? id,
          count
        }))
    );

    const folderRank = (name: string): number => {
      if (name === '(root)') return 2;
      if (name.startsWith('.') || name.startsWith('_')) return 1;
      return 0;
    };
    this.availableFolders.splice(
      0,
      this.availableFolders.length,
      ...Array.from(folderCounts.entries())
        .sort((a, b) => folderRank(a[0]) - folderRank(b[0]) || b[1] - a[1])
        .slice(0, 16)
        .map(([id, count]) => ({
          id,
          label: id === '(root)' ? '(root)' : `${id}/`,
          count
        }))
    );
  }

  private deriveCommunityLabel(
    cid: string,
    members: IndexedNode[],
    _rawAnalysis: RawAnalysisJson | null
  ): string {
    const graphifyName = this.graphifyCommunityNames.get(cid);
    if (graphifyName && !/^Community \d+$/.test(graphifyName)) return graphifyName;
    if (members.length === 0) return `Community ${cid}`;
    // Find dominant common folder/file prefix among non-external members
    const dirCounts = new Map<string, number>();
    for (const n of members) {
      if (!n.sourceFile) continue;
      const parts = n.sourceFile.split('/');
      const key = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0];
      dirCounts.set(key, (dirCounts.get(key) ?? 0) + 1);
    }
    let bestDir = '';
    let bestCount = 0;
    for (const [dir, count] of dirCounts.entries()) {
      if (count > bestCount) {
        bestDir = dir;
        bestCount = count;
      }
    }
    if (bestDir) {
      return `C${cid}: ${bestDir}`;
    }
    const top = [...members].sort((a, b) => b.degree - a.degree)[0];
    return top ? `C${cid}: ${top.label}` : `Community ${cid}`;
  }

  private computeMacroLayout(): void {
    if (this.nodes.length === 0) return;

    const commIds = Array.from(this.nodesByCommunity.keys()).sort();
    const commCount = Math.max(1, commIds.length);
    const goldenAngle = 2.399963229728653;
    const commCenters = new Map<string, { cx: number; cy: number }>();

    // Seed community centers in a 2D Vogel spiral (or compact ring for tiny graphs)
    if (commCount <= 6) {
      const ringRadius = Math.max(260, commCount * 85);
      commIds.forEach((cid, i) => {
        const angle = (2 * Math.PI * i) / commCount;
        commCenters.set(cid, {
          cx: Math.cos(angle) * ringRadius,
          cy: Math.sin(angle) * ringRadius
        });
      });
    } else {
      const spiralSpacing = 260;
      commIds.forEach((cid, i) => {
        const angle = i * goldenAngle;
        const r = i === 0 ? 0 : spiralSpacing * Math.sqrt(i + 0.5);
        commCenters.set(cid, {
          cx: Math.cos(angle) * r,
          cy: Math.sin(angle) * r
        });
      });
    }

    // Run a fast community-level ForceAtlas2 pass so related communities cluster in 2D space
    if (commCount > 2 && commCount <= 400) {
      const cg = new Graph({ multi: false, allowSelfLoops: false, type: 'undirected' });
      const nodeToComm = new Map<string, string>();
      for (const n of this.nodes) {
        nodeToComm.set(n.id, n.community);
      }
      for (const cid of commIds) {
        const center = commCenters.get(cid)!;
        const count = this.nodesByCommunity.get(cid)?.length ?? 1;
        cg.addNode(cid, {
          x: center.cx,
          y: center.cy,
          size: 4 + Math.sqrt(count) * 1.5
        });
      }
      for (const e of this.edges) {
        const sc = nodeToComm.get(e.source);
        const tc = nodeToComm.get(e.target);
        if (!sc || !tc || sc === tc) continue;
        if (cg.hasEdge(sc, tc)) {
          const prev = (cg.getEdgeAttribute(sc, tc, 'weight') as number) ?? 1;
          cg.setEdgeAttribute(sc, tc, 'weight', prev + e.weight);
        } else {
          cg.addEdge(sc, tc, { weight: e.weight });
        }
      }
      const cPos = forceAtlas2(cg, {
        iterations: 50,
        settings: {
          gravity: 0.6,
          scalingRatio: 45,
          strongGravityMode: false,
          barnesHutOptimize: commCount > 80,
          slowDown: 2
        }
      });
      for (const cid of commIds) {
        const p = cPos[cid];
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
          commCenters.set(cid, { cx: p.x, cy: p.y });
        }
      }
    }

    // Seed deterministic island coordinates around each community center
    for (const cid of commIds) {
      const center = commCenters.get(cid)!;
      const members = [...(this.nodesByCommunity.get(cid) ?? [])].sort((a, b) => b.degree - a.degree);
      const spread = Math.max(70, Math.sqrt(members.length) * 26);
      members.forEach((n, idx) => {
        const theta = idx * goldenAngle;
        const r = idx === 0 ? 0 : spread * Math.sqrt((idx + 1) / members.length);
        n.x = Math.round((center.cx + Math.cos(theta) * r) * 100) / 100;
        n.y = Math.round((center.cy + Math.sin(theta) * r) * 100) / 100;
      });
    }

    // Run lightweight ForceAtlas2 only up to 2500 nodes so startup stays crisp
    if (this.nodes.length <= 2500) {
      const g = new Graph({ multi: false, allowSelfLoops: false, type: 'undirected' });
      for (const n of this.nodes) {
        g.addNode(n.id, { x: n.x, y: n.y, size: 1 + Math.log1p(n.degree) });
      }
      for (const e of this.edges) {
        if (e.source === e.target) continue;
        if (!g.hasEdge(e.source, e.target)) {
          g.addEdge(e.source, e.target, { weight: e.weight });
        }
      }
      const positions = forceAtlas2(g, {
        iterations: this.nodes.length > 1200 ? 25 : 45,
        settings: {
          gravity: 0.4,
          scalingRatio: 4,
          strongGravityMode: false,
          barnesHutOptimize: this.nodes.length > 350,
          slowDown: 2
        }
      });
      for (const n of this.nodes) {
        const p = positions[n.id];
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
          n.x = Math.round(p.x * 100) / 100;
          n.y = Math.round(p.y * 100) / 100;
        }
      }
    }
  }

  private buildSummary(
    rawAnalysis: RawAnalysisJson | null,
    filter?: { language?: string; folder?: string }
  ): GraphSummary {
    const hasFilter = Boolean(filter?.language || filter?.folder);
    const activeNodes = hasFilter
      ? this.nodes.filter((n) => matchesFacet(n, filter?.language, filter?.folder))
      : this.nodes;
    const activeNodeSet = hasFilter ? new Set(activeNodes.map((n) => n.id)) : null;
    const activeEdges = activeNodeSet
      ? this.edges.filter((e) => activeNodeSet.has(e.source) && activeNodeSet.has(e.target))
      : this.edges;

    const relations: Record<string, number> = {};
    const fileTypes: Record<string, number> = {};
    const fileSetAll = new Set<string>();
    const commMap = new Map<string, IndexedNode[]>();
    let extractedLinks = 0;
    let inferredLinks = 0;

    for (const n of activeNodes) {
      fileTypes[n.fileType] = (fileTypes[n.fileType] ?? 0) + 1;
      if (n.sourceFile) fileSetAll.add(n.sourceFile);
      const list = commMap.get(n.community) ?? [];
      list.push(n);
      commMap.set(n.community, list);
    }
    for (const e of activeEdges) {
      relations[e.relation] = (relations[e.relation] ?? 0) + 1;
      if (e.confidence === 'INFERRED') inferredLinks += 1;
      else extractedLinks += 1;
    }

    const communities: CommunitySummary[] = [];
    for (const [cid, members] of commMap.entries()) {
      const fileSet = new Set<string>();
      for (const m of members) {
        if (m.sourceFile) fileSet.add(m.sourceFile);
      }
      let cohesion = !hasFilter ? rawAnalysis?.cohesion?.[cid] : undefined;
      if (typeof cohesion !== 'number' || !Number.isFinite(cohesion)) {
        cohesion = this.computeCommunityCohesion(cid, members);
      }
      const topNodes = [...members]
        .sort((a, b) => b.degree - a.degree)
        .slice(0, 4)
        .map((m) => ({ id: m.id, label: m.label, degree: m.degree }));

      communities.push({
        id: cid,
        label: this.communityLabels.get(cid) ?? `Community ${cid}`,
        nodeCount: members.length,
        fileCount: fileSet.size,
        cohesion,
        topNodes,
        color: this.communityColors.get(cid) ?? '#38bdf8'
      });
    }
    communities.sort((a, b) => b.nodeCount - a.nodeCount);

    const godPool = [...activeNodes].sort((a, b) => b.degree - a.degree);
    const gods: GodNodeInfo[] = (
      !hasFilter && rawAnalysis?.gods && rawAnalysis.gods.length > 0
        ? rawAnalysis.gods.map((g) => {
            const node = this.nodesById.get(g.id);
            const item: GodNodeInfo = {
              id: g.id,
              label: g.label || node?.label || g.id,
              degree: g.degree,
              community: node?.community ?? 'unassigned'
            };
            if (node?.fileType) item.fileType = node.fileType;
            if (node?.sourceFile) item.sourceFile = node.sourceFile;
            if (node?.sourceLocation) item.sourceLocation = node.sourceLocation;
            return item;
          })
        : godPool.slice(0, 12).map((n) => {
            const item: GodNodeInfo = {
              id: n.id,
              label: n.label,
              degree: n.degree,
              community: n.community,
              fileType: n.fileType
            };
            if (n.sourceFile) item.sourceFile = n.sourceFile;
            if (n.sourceLocation) item.sourceLocation = n.sourceLocation;
            return item;
          })
    ).slice(0, 12);

    const surprises: SurpriseInfo[] = (
      !hasFilter && rawAnalysis?.surprises && rawAnalysis.surprises.length > 0
        ? rawAnalysis.surprises.map((s) => {
            const item: SurpriseInfo = {
              source: s.source,
              target: s.target,
              sourceFiles: s.source_files ?? [],
              relation: s.relation ?? 'uses',
              confidence: s.confidence ?? 'INFERRED',
              why: s.why ?? 'Cross-community inferred edge'
            };
            const sid = this.findIdByLabel(s.source);
            const tid = this.findIdByLabel(s.target);
            if (sid) item.sourceId = sid;
            if (tid) item.targetId = tid;
            return item;
          })
        : this.computeFallbackSurprises(activeNodeSet)
    ).slice(0, 20);

    const cycles = this.detectFileCycles(5, 20, activeNodeSet);
    const isStale = Boolean(
      this.builtAtCommit && this.headCommit && this.builtAtCommit !== this.headCommit
    );
    const defaultFocusNodeId = pickDefaultFocusNodeId(activeNodes);

    const summary: GraphSummary = {
      workspaceId: this.workspaceId,
      workspaceName: this.workspaceName,
      graphPath: this.graphPath,
      loaded: true,
      freshness: {
        builtAtCommit: this.builtAtCommit,
        headCommit: this.headCommit,
        isStale,
        graphifyVersion: this.graphifyVersion,
        schemaVersion: this.schemaVersion
      },
      stats: {
        nodes: activeNodes.length,
        links: activeEdges.length,
        communities: communities.length,
        files: hasFilter ? fileSetAll.size : this.nodesByFile.size,
        extractedLinks,
        inferredLinks,
        relations,
        fileTypes
      },
      communities: communities.slice(0, 150),
      gods,
      cycles,
      surprises,
      superGraphThresholdExceeded: activeNodes.length > SUPERGRAPH_NODE_THRESHOLD,
      availableLanguages: this.availableLanguages,
      availableFolders: this.availableFolders
    };
    if (defaultFocusNodeId) summary.defaultFocusNodeId = defaultFocusNodeId;
    if (hasFilter) {
      const activeFilter: { language?: string; folder?: string } = {};
      if (filter?.language) activeFilter.language = filter.language;
      if (filter?.folder) activeFilter.folder = filter.folder;
      summary.activeFilter = activeFilter;
    }
    return summary;
  }

  private findIdByLabel(label: string): string | undefined {
    const clean = label.toLowerCase();
    for (const n of this.nodes) {
      if (n.label.toLowerCase() === clean) return n.id;
    }
    return undefined;
  }

  private computeCommunityCohesion(cid: string, members: IndexedNode[]): number {
    if (members.length <= 1) return 1;
    let internal = 0;
    let incident = 0;
    for (const m of members) {
      for (const e of this.outgoingById.get(m.id) ?? []) {
        incident += 1;
        if (this.nodesById.get(e.target)?.community === cid) {
          internal += 1;
        }
      }
    }
    return incident === 0 ? 0 : Math.round((internal / incident) * 1000) / 1000;
  }

  private computeFallbackSurprises(allowedNodes?: Set<string> | null): SurpriseInfo[] {
    const out: SurpriseInfo[] = [];
    for (const e of this.edges) {
      if (e.confidence !== 'INFERRED') continue;
      if (allowedNodes && (!allowedNodes.has(e.source) || !allowedNodes.has(e.target))) continue;
      const s = this.nodesById.get(e.source);
      const t = this.nodesById.get(e.target);
      if (!s || !t || s.community === t.community) continue;
      out.push({
        source: s.label,
        target: t.label,
        sourceId: s.id,
        targetId: t.id,
        sourceFiles: [s.sourceFile, t.sourceFile].filter((v): v is string => Boolean(v)),
        relation: e.relation,
        confidence: e.confidence,
        why: 'inferred cross-community bridge'
      });
      if (out.length >= 15) break;
    }
    return out;
  }

  detectFileCycles(maxLength = 5, top = 20, allowedNodes?: Set<string> | null): CycleInfo[] {
    const adj = new Map<string, Set<string>>();
    for (const e of this.edges) {
      if (e.relation !== 'imports' && e.relation !== 'imports_from') continue;
      if (allowedNodes && (!allowedNodes.has(e.source) || !allowedNodes.has(e.target))) continue;
      const sf = this.nodesById.get(e.source)?.sourceFile;
      const tf = this.nodesById.get(e.target)?.sourceFile;
      if (!sf || !tf || sf === tf) continue;
      const set = adj.get(sf) ?? new Set<string>();
      set.add(tf);
      adj.set(sf, set);
    }

    const seenKeys = new Set<string>();
    const cycles: CycleInfo[] = [];
    const nodes = Array.from(adj.keys()).sort();

    const canonicalKey = (cycle: string[]): string => {
      let minIdx = 0;
      for (let i = 1; i < cycle.length; i += 1) {
        if (cycle[i] < cycle[minIdx]) minIdx = i;
      }
      const rotated = [...cycle.slice(minIdx), ...cycle.slice(0, minIdx)];
      return rotated.join(' -> ');
    };

    const dfs = (start: string, curr: string, path: string[], visited: Set<string>): void => {
      if (cycles.length >= top) return;
      const neighbors = adj.get(curr);
      if (!neighbors) return;
      for (const next of neighbors) {
        if (next === start && path.length >= 2) {
          const key = canonicalKey(path);
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            cycles.push({ files: [...path, start], length: path.length });
          }
          continue;
        }
        if (!visited.has(next) && next > start && path.length < maxLength) {
          visited.add(next);
          path.push(next);
          dfs(start, next, path, visited);
          path.pop();
          visited.delete(next);
        }
      }
    };

    for (const start of nodes) {
      if (cycles.length >= top) break;
      dfs(start, start, [start], new Set([start]));
    }

    return cycles.sort((a, b) => a.length - b.length);
  }

  getSummary(filter?: { language?: string; folder?: string }): GraphSummary {
    if (!this.loaded || (!filter?.language && !filter?.folder)) {
      return this.summaryCache;
    }
    return this.buildSummary(this.rawAnalysisRef, filter);
  }

  getMacroPage(req: MacroPageRequest = {}): MacroPageResult {
    const commFilter = req.communityIds?.length ? new Set(req.communityIds) : null;
    const includeInferred = req.includeInferred !== false;
    const includeRationale = req.includeRationale !== false;
    const includeExternal = req.includeExternal !== false;
    const query = req.search?.trim().toLowerCase() ?? '';
    const hasNarrowFilter = Boolean(commFilter) || Boolean(query);

    const filteredNodes = this.nodes.filter((n) => {
      if (!matchesFacet(n, req.language, req.folder)) return false;
      if (commFilter && !commFilter.has(n.community)) return false;
      if (!includeRationale && n.fileType === 'rationale') return false;
      if (!includeExternal && n.isExternal) return false;
      if (
        query &&
        !n.normLabel.includes(query) &&
        !(n.sourceFile && n.sourceFile.toLowerCase().includes(query))
      ) {
        return false;
      }
      return true;
    });

    const nodeSet = new Set(filteredNodes.map((n) => n.id));
    const filteredEdges = this.edges.filter((e) => {
      if (!includeInferred && e.confidence === 'INFERRED') return false;
      return nodeSet.has(e.source) && nodeSet.has(e.target);
    });

    if (filteredNodes.length > SUPERGRAPH_NODE_THRESHOLD && !hasNarrowFilter) {
      return this.buildSuperGraphPage(filteredNodes, filteredEdges);
    }

    const compactNodes: CompactMacroNode[] = filteredNodes.map((n) => {
      const item: CompactMacroNode = {
        id: n.id,
        l: n.label,
        c: n.community,
        t: n.fileType,
        d: n.degree,
        x: n.x,
        y: n.y
      };
      if (n.sourceFile) item.f = n.sourceFile;
      if (n.line) item.s = n.line;
      if (n.isExternal) item.ext = true;
      return item;
    });

    const compactEdges: CompactMacroEdge[] = filteredEdges.map((e) => {
      const item: CompactMacroEdge = {
        s: e.source,
        t: e.target,
        r: e.relation
      };
      if (e.confidence === 'INFERRED') item.inf = 1;
      if (e.weight !== 1) item.w = e.weight;
      return item;
    });

    const nodeLimit = Math.max(50, Math.min(req.limit ?? 600, 1500));
    const cursorParts = (req.cursor ?? 'n:0').split(':');
    const phase = cursorParts[0] === 'e' ? 'e' : 'n';
    const offset = Math.max(0, Number.parseInt(cursorParts[1] ?? '0', 10) || 0);

    const pagesCountEstimate = Math.max(
      1,
      Math.ceil(compactNodes.length / nodeLimit) + Math.ceil(compactEdges.length / 2500)
    );

    const outNodes: CompactMacroNode[] = [];
    const outEdges: CompactMacroEdge[] = [];
    let nextCursor: string | null = null;
    let pageIndex = 0;

    if (phase === 'n') {
      pageIndex = Math.floor(offset / nodeLimit);
      let idx = offset;
      while (idx < compactNodes.length && outNodes.length < nodeLimit) {
        outNodes.push(compactNodes[idx]);
        if (outNodes.length % 50 === 0 && byteLength({ nodes: outNodes, edges: [] }) > MAX_PAGE_BYTES) {
          outNodes.pop();
          break;
        }
        idx += 1;
      }
      if (idx < compactNodes.length) {
        nextCursor = `n:${idx}`;
      } else if (compactEdges.length > 0) {
        // Pack edges into the remaining budget if space allows, otherwise start edge phase
        let eIdx = 0;
        while (eIdx < compactEdges.length) {
          outEdges.push(compactEdges[eIdx]);
          if (outEdges.length % 100 === 0 && byteLength({ nodes: outNodes, edges: outEdges }) > MAX_PAGE_BYTES) {
            outEdges.pop();
            break;
          }
          eIdx += 1;
        }
        nextCursor = eIdx < compactEdges.length ? `e:${eIdx}` : null;
      }
    } else {
      const nodePages = Math.max(1, Math.ceil(compactNodes.length / nodeLimit));
      pageIndex = nodePages + Math.floor(offset / 2500);
      let eIdx = offset;
      while (eIdx < compactEdges.length) {
        outEdges.push(compactEdges[eIdx]);
        if (outEdges.length % 100 === 0 && byteLength({ nodes: [], edges: outEdges }) > MAX_PAGE_BYTES) {
          outEdges.pop();
          break;
        }
        eIdx += 1;
      }
      nextCursor = eIdx < compactEdges.length ? `e:${eIdx}` : null;
    }

    return {
      mode: 'full',
      page: pageIndex,
      totalPages: Math.max(pageIndex + (nextCursor ? 2 : 1), pagesCountEstimate),
      nextCursor,
      nodes: outNodes,
      edges: outEdges,
      totalNodes: compactNodes.length,
      totalEdges: compactEdges.length
    };
  }

  private buildSuperGraphPage(
    activeNodes: IndexedNode[] = this.nodes,
    activeEdges: IndexedEdge[] = this.edges
  ): MacroPageResult {
    const commCounts = new Map<string, number>();
    for (const n of activeNodes) {
      commCounts.set(n.community, (commCounts.get(n.community) ?? 0) + 1);
    }
    const communities = Array.from(commCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 150)
      .map(([cid, count]) => ({
        id: cid,
        label: this.communityLabels.get(cid) ?? `Community ${cid}`,
        nodeCount: count
      }));
    const includedIds = new Set(communities.map((c) => c.id));

    const nodes: CompactMacroNode[] = communities.map((c, idx) => {
      const theta = idx * 2.399963229728653;
      const r = idx === 0 ? 0 : 90 * Math.sqrt(idx);
      return {
        id: `community:${c.id}`,
        l: c.label,
        c: c.id,
        t: 'community',
        d: c.nodeCount,
        x: Math.round(Math.cos(theta) * r * 100) / 100,
        y: Math.round(Math.sin(theta) * r * 100) / 100
      };
    });

    const pairMap = new Map<string, { s: string; t: string; w: number; inf: boolean }>();
    for (const e of activeEdges) {
      const sc = this.nodesById.get(e.source)?.community;
      const tc = this.nodesById.get(e.target)?.community;
      if (!sc || !tc || sc === tc || !includedIds.has(sc) || !includedIds.has(tc)) continue;
      const key = `${sc}->${tc}`;
      const existing = pairMap.get(key);
      if (existing) {
        existing.w += 1;
        if (e.confidence === 'INFERRED') existing.inf = true;
      } else {
        pairMap.set(key, {
          s: `community:${sc}`,
          t: `community:${tc}`,
          w: 1,
          inf: e.confidence === 'INFERRED'
        });
      }
    }

    const sortedEdges = Array.from(pairMap.values()).sort((a, b) => b.w - a.w);
    const edges: CompactMacroEdge[] = [];
    for (const p of sortedEdges) {
      const edge: CompactMacroEdge = { s: p.s, t: p.t, r: 'bridges', w: p.w };
      if (p.inf) edge.inf = 1;
      edges.push(edge);
      if (edges.length % 100 === 0 && byteLength({ nodes, edges }) > MAX_PAGE_BYTES) {
        edges.pop();
        break;
      }
    }

    return {
      mode: 'supergraph',
      page: 0,
      totalPages: 1,
      nextCursor: null,
      nodes,
      edges,
      totalNodes: nodes.length,
      totalEdges: edges.length
    };
  }

  getSubgraph(req: SubgraphRequest): SubgraphResult {
    const depth = Math.max(1, Math.min(req.depth ?? 2, 3));
    const maxNodes = Math.max(10, Math.min(req.maxNodes ?? 120, 250));
    const includeInferred = req.includeInferred !== false;
    const relationFilter = req.relations?.length ? new Set(req.relations) : null;
    const hasFacetFilter = Boolean(req.language || req.folder);

    const edgeAllowed = (e: IndexedEdge): boolean => {
      if (!includeInferred && e.confidence === 'INFERRED') return false;
      if (relationFilter && !relationFilter.has(e.relation)) return false;
      return true;
    };

    const roleMap = new Map<string, { role: SubgraphNodeRole; hop: number }>();

    if (req.mode === 'community') {
      const cid = req.communityId ?? this.summaryCache.communities[0]?.id;
      const members = [...(this.nodesByCommunity.get(cid ?? '') ?? [])]
        .filter((m) => matchesFacet(m, req.language, req.folder))
        .sort((a, b) => b.degree - a.degree);
      const selected = members.slice(0, maxNodes);
      for (const m of selected) {
        roleMap.set(m.id, { role: 'member', hop: 0 });
      }
      // Add top 1-hop external bridge neighbors if capacity remains
      for (const m of selected) {
        if (roleMap.size >= maxNodes) break;
        for (const e of this.outgoingById.get(m.id) ?? []) {
          if (!edgeAllowed(e)) continue;
          if (!roleMap.has(e.target) && roleMap.size < maxNodes) {
            roleMap.set(e.target, { role: 'bridge', hop: 1 });
          }
        }
      }
      return this.materializeSubgraph('community', undefined, roleMap, edgeAllowed, members.length > selected.length, members.length);
    }

    const filteredPool = hasFacetFilter
      ? this.nodes.filter((n) => matchesFacet(n, req.language, req.folder))
      : this.nodes;
    const focusId =
      req.nodeId ??
      pickDefaultFocusNodeId(filteredPool) ??
      this.summaryCache.defaultFocusNodeId ??
      this.summaryCache.gods[0]?.id ??
      this.nodes[0]?.id;
    if (!focusId || !this.nodesById.has(focusId)) {
      return { mode: req.mode, nodes: [], edges: [], truncated: false, totalMatched: 0 };
    }

    const neighborAllowed = (id: string): boolean => {
      if (!hasFacetFilter) return true;
      const node = this.nodesById.get(id);
      return Boolean(node && matchesFacet(node, req.language, req.folder));
    };

    if (req.mode === 'path') {
      const targetId = req.targetNodeId;
      if (!targetId || !this.nodesById.has(targetId)) {
        roleMap.set(focusId, { role: 'focus', hop: 0 });
        return this.materializeSubgraph('path', focusId, roleMap, edgeAllowed, false, 1);
      }
      const g = new Graph({ multi: false, allowSelfLoops: false, type: 'undirected' });
      for (const n of this.nodes) g.addNode(n.id);
      for (const e of this.edges) {
        if (!edgeAllowed(e) || e.source === e.target) continue;
        if (!g.hasEdge(e.source, e.target)) g.addEdge(e.source, e.target);
      }
      const pathIds = bidirectional(g, focusId, targetId);
      if (pathIds && pathIds.length > 0) {
        pathIds.forEach((id, idx) => {
          roleMap.set(id, {
            role: idx === 0 ? 'focus' : idx === pathIds.length - 1 ? 'callee' : 'bridge',
            hop: idx
          });
        });
      } else {
        roleMap.set(focusId, { role: 'focus', hop: 0 });
        roleMap.set(targetId, { role: 'callee', hop: 1 });
      }
      return this.materializeSubgraph('path', focusId, roleMap, edgeAllowed, false, roleMap.size);
    }

    roleMap.set(focusId, { role: 'focus', hop: 0 });

    // Reverse BFS (callers / affected)
    const revQueue: Array<{ id: string; hop: number }> = [{ id: focusId, hop: 0 }];
    const revSeen = new Set([focusId]);
    while (revQueue.length > 0 && roleMap.size < maxNodes) {
      const curr = revQueue.shift()!;
      if (curr.hop >= depth) continue;
      for (const e of this.incomingById.get(curr.id) ?? []) {
        if (!edgeAllowed(e)) continue;
        if (!neighborAllowed(e.source)) continue;
        if (revSeen.has(e.source)) continue;
        revSeen.add(e.source);
        const srcNode = this.nodesById.get(e.source);
        const role: SubgraphNodeRole =
          req.mode === 'blast'
            ? 'affected'
            : isTestFile(srcNode?.sourceFile)
              ? 'test'
              : 'caller';
        if (!roleMap.has(e.source)) {
          roleMap.set(e.source, { role, hop: curr.hop + 1 });
        }
        revQueue.push({ id: e.source, hop: curr.hop + 1 });
        if (roleMap.size >= maxNodes) break;
      }
    }

    // Forward BFS (callees / tests) for ego mode
    if (req.mode === 'ego') {
      const fwdQueue: Array<{ id: string; hop: number }> = [{ id: focusId, hop: 0 }];
      const fwdSeen = new Set([focusId]);
      while (fwdQueue.length > 0 && roleMap.size < maxNodes) {
        const curr = fwdQueue.shift()!;
        if (curr.hop >= depth) continue;
        for (const e of this.outgoingById.get(curr.id) ?? []) {
          if (!edgeAllowed(e)) continue;
          if (!neighborAllowed(e.target)) continue;
          if (fwdSeen.has(e.target)) continue;
          fwdSeen.add(e.target);
          const dstNode = this.nodesById.get(e.target);
          const role: SubgraphNodeRole = isTestFile(dstNode?.sourceFile) ? 'test' : 'callee';
          if (!roleMap.has(e.target)) {
            roleMap.set(e.target, { role, hop: curr.hop + 1 });
          }
          fwdQueue.push({ id: e.target, hop: curr.hop + 1 });
          if (roleMap.size >= maxNodes) break;
        }
      }
    }

    return this.materializeSubgraph(
      req.mode,
      focusId,
      roleMap,
      edgeAllowed,
      roleMap.size >= maxNodes,
      roleMap.size
    );
  }

  private materializeSubgraph(
    mode: SubgraphRequest['mode'],
    focusId: string | undefined,
    roleMap: Map<string, { role: SubgraphNodeRole; hop: number }>,
    edgeAllowed: (e: IndexedEdge) => boolean,
    truncated: boolean,
    totalMatched: number
  ): SubgraphResult {
    const nodes: SubgraphNode[] = [];
    for (const [id, meta] of roleMap.entries()) {
      const n = this.nodesById.get(id);
      if (!n) continue;
      const nodeItem: SubgraphNode = {
        id: n.id,
        label: n.label,
        community: n.community,
        fileType: n.fileType,
        degree: n.degree,
        inDegree: n.inDegree,
        outDegree: n.outDegree,
        role: meta.role,
        hop: meta.hop,
        isExternal: n.isExternal
      };
      if (n.sourceFile) nodeItem.sourceFile = n.sourceFile;
      if (n.sourceLocation) nodeItem.sourceLocation = n.sourceLocation;
      nodes.push(nodeItem);
    }

    const edges: SubgraphEdge[] = [];
    for (const e of this.edges) {
      if (!edgeAllowed(e)) continue;
      if (!roleMap.has(e.source) || !roleMap.has(e.target)) continue;
      const edgeItem: SubgraphEdge = {
        id: e.id,
        source: e.source,
        target: e.target,
        relation: e.relation,
        confidence: e.confidence,
        weight: e.weight
      };
      if (e.sourceFile) edgeItem.sourceFile = e.sourceFile;
      if (e.sourceLocation) edgeItem.sourceLocation = e.sourceLocation;
      if (e.context) edgeItem.context = e.context;
      edges.push(edgeItem);
    }

    const result: SubgraphResult = { mode, nodes, edges, truncated, totalMatched };
    if (focusId) result.focusId = focusId;
    return result;
  }

  getNodeDetail(id: string): NodeDetail | null {
    const n = this.nodesById.get(id);
    if (!n) return null;

    const groupLinks = (
      links: IndexedEdge[],
      pickPeerId: (e: IndexedEdge) => string
    ): Record<string, LinkedNodeRef[]> => {
      const grouped: Record<string, LinkedNodeRef[]> = {};
      for (const e of links) {
        const peer = this.nodesById.get(pickPeerId(e));
        if (!peer) continue;
        const list = grouped[e.relation] ?? [];
        const ref: LinkedNodeRef = {
          id: peer.id,
          label: peer.label,
          confidence: e.confidence
        };
        if (peer.sourceFile) ref.sourceFile = peer.sourceFile;
        if (peer.sourceLocation) ref.sourceLocation = peer.sourceLocation;
        if (e.context) ref.context = e.context;
        list.push(ref);
        grouped[e.relation] = list;
      }
      return grouped;
    };

    const detail: NodeDetail = {
      id: n.id,
      label: n.label,
      community: n.community,
      communityLabel: this.communityLabels.get(n.community) ?? `Community ${n.community}`,
      fileType: n.fileType,
      degree: n.degree,
      isExternal: n.isExternal,
      isCallable: n.isCallable,
      incoming: groupLinks(this.incomingById.get(n.id) ?? [], (e) => e.source),
      outgoing: groupLinks(this.outgoingById.get(n.id) ?? [], (e) => e.target)
    };
    if (n.sourceFile) detail.sourceFile = n.sourceFile;
    if (n.sourceLocation) detail.sourceLocation = n.sourceLocation;
    if (n.line !== undefined) detail.line = n.line;
    return detail;
  }

  search(req: SearchRequest): SearchResult {
    const q = (req.query ?? '').trim().toLowerCase();
    const limit = Math.max(1, Math.min(req.limit ?? 30, 100));

    const scored: SearchHit[] = [];
    for (const n of this.nodes) {
      if (!matchesFacet(n, req.language, req.folder)) continue;
      if (req.communityId && n.community !== req.communityId) continue;
      if (req.fileType && n.fileType !== req.fileType) continue;

      let score = 0;
      if (!q) {
        score = n.degree;
      } else if (n.normLabel === q) {
        score = 1000 + n.degree;
      } else if (n.normLabel.startsWith(q)) {
        score = 500 + n.degree;
      } else if (n.normLabel.includes(q)) {
        score = 200 + n.degree;
      } else if (n.sourceFile && n.sourceFile.toLowerCase().includes(q)) {
        score = 100 + n.degree;
      } else {
        continue;
      }

      const hit: SearchHit = {
        id: n.id,
        label: n.label,
        community: n.community,
        fileType: n.fileType,
        degree: n.degree,
        score
      };
      if (n.sourceFile) hit.sourceFile = n.sourceFile;
      if (n.sourceLocation) hit.sourceLocation = n.sourceLocation;
      scored.push(hit);
    }

    scored.sort((a, b) => b.score - a.score);
    return {
      hits: scored.slice(0, limit),
      total: scored.length
    };
  }

  findNodeAtLocation(sourceFile: string, line?: number): IndexedNode | null {
    const norm = normalizePath(sourceFile);
    let candidates = this.nodesByFile.get(norm);
    if (!candidates || candidates.length === 0) {
      // Try suffix match when host provides an absolute or nested path
      for (const [fileKey, list] of this.nodesByFile.entries()) {
        if (norm.endsWith('/' + fileKey) || norm === fileKey) {
          candidates = list;
          break;
        }
      }
    }
    if (!candidates || candidates.length === 0) return null;

    if (typeof line !== 'number' || !Number.isFinite(line)) {
      return [...candidates].sort((a, b) => b.degree - a.degree)[0];
    }

    // Prefer nearest symbol whose start line is <= cursor line; fallback to closest line
    let bestBefore: IndexedNode | null = null;
    let bestClosest: IndexedNode | null = null;
    let bestClosestDist = Number.POSITIVE_INFINITY;

    for (const n of candidates) {
      if (n.line === undefined) continue;
      if (n.line <= line && (!bestBefore || n.line > (bestBefore.line ?? 0))) {
        bestBefore = n;
      }
      const dist = Math.abs(n.line - line);
      if (dist < bestClosestDist) {
        bestClosestDist = dist;
        bestClosest = n;
      }
    }

    return bestBefore ?? bestClosest ?? candidates[0];
  }
}

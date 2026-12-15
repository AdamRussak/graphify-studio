import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { CompactMacroEdge, CompactMacroNode, RawGraphJson } from '@graphify-studio/protocol';
import { GraphIndex, runGraphifySync } from '../src/index.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..');
const HAS_REAL_GRAPH = existsSync(join(REPO_ROOT, 'graphify-out', 'graph.json'));
const textEncoder = new TextEncoder();

function buildSyntheticGraph(nodeCount: number, communityCount = 10): RawGraphJson {
  const nodes: RawGraphJson['nodes'] = [];
  const links: RawGraphJson['links'] = [];

  for (let i = 0; i < nodeCount; i += 1) {
    const community = i % communityCount;
    nodes.push({
      id: `node_${i}`,
      label: `Symbol${i}`,
      norm_label: `symbol${i}`,
      community,
      file_type: 'code',
      source_file: `src/mod_${community}/file_${i % 20}.ts`,
      source_location: `L${(i % 100) + 1}`,
      _callable: i % 2 === 0
    });
  }

  for (let i = 0; i < nodeCount; i += 1) {
    const next = (i + 1) % nodeCount;
    links.push({
      source: `node_${i}`,
      target: `node_${next}`,
      relation: i % 3 === 0 ? 'calls' : 'imports',
      confidence: i % 11 === 0 ? 'INFERRED' : 'EXTRACTED',
      weight: 1
    });
    if (i + communityCount < nodeCount) {
      links.push({
        source: `node_${i}`,
        target: `node_${i + communityCount}`,
        relation: 'calls',
        confidence: 'EXTRACTED',
        weight: 1
      });
    }
  }

  return {
    directed: true,
    multigraph: false,
    graph: {
      schema_version: '1.0',
      graphify_version: '0.3.0'
    },
    nodes,
    links
  };
}

describe.skipIf(!HAS_REAL_GRAPH)('GraphIndex — real repository graph', () => {
  let index: GraphIndex;
  let summary: ReturnType<GraphIndex['getSummary']>;

  beforeAll(() => {
    index = GraphIndex.fromDirectory(REPO_ROOT, 'local', 'ai-agents');
    summary = index.getSummary();
  });

  it('loads summary stats, communities, gods, and surprises from the repository graph', () => {
    expect(summary.loaded).toBe(true);
    expect(summary.error).toBeUndefined();
    expect(summary.stats.nodes).toBeGreaterThanOrEqual(930);
    expect(summary.stats.links).toBeGreaterThanOrEqual(2287);
    expect(summary.stats.communities).toBeGreaterThanOrEqual(18);
    expect(summary.gods.length).toBeGreaterThan(0);
    expect(summary.surprises.length).toBeGreaterThan(0);
    expect(summary.superGraphThresholdExceeded).toBe(false);
  });

  it('finds RepoTest via search and findNodeAtLocation', () => {
    const searchRes = index.search({ query: 'RepoTest' });
    expect(searchRes.total).toBeGreaterThan(0);
    const repoTestHit = searchRes.hits.find((h) => h.label === 'RepoTest');
    expect(repoTestHit).toBeDefined();
    expect(repoTestHit?.id).toBe('agents_graphify_agent_tests_helpers_repotest');

    const resolved = index.findNodeAtLocation('agents/graphify-agent/tests/helpers.py', 82);
    expect(resolved).not.toBeNull();
    expect(resolved?.label).toBe('RepoTest');
    expect(resolved?.id).toBe('agents_graphify_agent_tests_helpers_repotest');
  });

  it('supports getSubgraph for ego, blast, community, and path modes', () => {
    const focusId = 'agents_graphify_agent_tests_helpers_repotest';

    const ego = index.getSubgraph({ mode: 'ego', nodeId: focusId, depth: 2 });
    expect(ego.mode).toBe('ego');
    expect(ego.focusId).toBe(focusId);
    expect(ego.nodes.some((n) => n.id === focusId && n.role === 'focus')).toBe(true);
    expect(ego.nodes.length).toBeGreaterThan(1);

    const blast = index.getSubgraph({ mode: 'blast', nodeId: summary.gods[0].id, depth: 2 });
    expect(blast.mode).toBe('blast');
    expect(blast.focusId).toBe(summary.gods[0].id);
    expect(blast.nodes.some((n) => n.role === 'focus')).toBe(true);

    const comm = index.getSubgraph({
      mode: 'community',
      communityId: summary.communities[0].id,
      maxNodes: 40
    });
    expect(comm.mode).toBe('community');
    expect(comm.nodes.length).toBeGreaterThan(0);
    expect(comm.nodes.length).toBeLessThanOrEqual(40);
    expect(comm.nodes.some((n) => n.role === 'member')).toBe(true);

    const path = index.getSubgraph({
      mode: 'path',
      nodeId: summary.gods[0].id,
      targetNodeId: focusId
    });
    expect(path.mode).toBe('path');
    expect(path.nodes.some((n) => n.id === summary.gods[0].id)).toBe(true);
    expect(path.nodes.some((n) => n.id === focusId)).toBe(true);
  });

  it('returns grouped incoming and outgoing edges from getNodeDetail', () => {
    const targetId = summary.gods[0].id;
    const detail = index.getNodeDetail(targetId);
    expect(detail).not.toBeNull();
    expect(detail?.id).toBe(targetId);
    expect(detail?.degree).toBeGreaterThan(0);

    const totalGrouped =
      Object.values(detail!.incoming).reduce((acc, arr) => acc + arr.length, 0) +
      Object.values(detail!.outgoing).reduce((acc, arr) => acc + arr.length, 0);
    expect(totalGrouped).toBeGreaterThan(0);

    expect(index.getNodeDetail('non_existent_node_id')).toBeNull();
  });

  it('detectFileCycles returns an array of CycleInfo', () => {
    const cycles = index.detectFileCycles();
    expect(Array.isArray(cycles)).toBe(true);
    for (const cycle of cycles) {
      expect(Array.isArray(cycle.files)).toBe(true);
      expect(cycle.length).toBeGreaterThanOrEqual(2);
      expect(cycle.files.length).toBe(cycle.length + 1);
      expect(cycle.files[0]).toBe(cycle.files[cycle.files.length - 1]);
    }
  });
});

describe('GraphIndex — fallback & error handling', () => {
  it('derives fallback communities, cohesion, gods, and surprises when .graphify_analysis.json is null', () => {
    const rawGraph: RawGraphJson = {
      nodes: [
        {
          id: 'a1',
          label: 'AlphaEntry',
          community: 0,
          source_file: 'src/alpha/entry.ts',
          source_location: 'L10',
          _callable: true
        },
        {
          id: 'a2',
          label: 'AlphaHelper',
          community: 0,
          source_file: 'src/alpha/helper.ts',
          source_location: 'L5'
        },
        {
          id: 'b1',
          label: 'BetaService',
          community: 1,
          source_file: 'src/beta/service.ts',
          source_location: 'L20',
          _callable: true
        },
        {
          id: 'b2',
          label: 'BetaStore',
          community: 1,
          source_file: 'src/beta/store.ts',
          source_location: 'L1'
        }
      ],
      links: [
        { source: 'a1', target: 'a2', relation: 'calls', confidence: 'EXTRACTED' },
        { source: 'a2', target: 'a1', relation: 'imports', confidence: 'EXTRACTED' },
        { source: 'b1', target: 'b2', relation: 'calls', confidence: 'EXTRACTED' },
        { source: 'a1', target: 'b1', relation: 'semantically_similar_to', confidence: 'INFERRED' }
      ]
    };

    const idx = GraphIndex.fromRawText(JSON.stringify(rawGraph), null, {
      workspaceId: 'fallback-ws',
      workspaceName: 'fallback',
      graphPath: null
    });
    const summary = idx.getSummary();

    expect(summary.loaded).toBe(true);
    expect(summary.communities).toHaveLength(2);
    expect(summary.communities.every((c) => typeof c.cohesion === 'number' && c.cohesion >= 0)).toBe(true);
    expect(summary.gods.length).toBeGreaterThan(0);
    expect(summary.gods[0].id).toBe('a1');
    expect(summary.surprises).toHaveLength(1);
    expect(summary.surprises[0].sourceId).toBe('a1');
    expect(summary.surprises[0].targetId).toBe('b1');
    expect(summary.surprises[0].confidence).toBe('INFERRED');
  });

  it('returns loaded: false and an error string on invalid JSON without throwing', () => {
    const idx = GraphIndex.fromRawText('{bad json', null, {
      workspaceId: 'bad-ws',
      workspaceName: 'bad',
      graphPath: null
    });
    const summary = idx.getSummary();

    expect(summary.loaded).toBe(false);
    expect(typeof summary.error).toBe('string');
    expect(summary.error!.length).toBeGreaterThan(0);
    expect(summary.stats.nodes).toBe(0);
  });
});

describe('GraphIndex — 5,000-node stress & pagination', () => {
  it('paginates a 4,500-node graph under 512,000 bytes per page and recovers all nodes & edges', () => {
    const raw = buildSyntheticGraph(4500, 12);
    const idx = GraphIndex.fromRawText(JSON.stringify(raw), null, {
      workspaceId: 'stress-4500',
      workspaceName: 'stress-4500',
      graphPath: null
    });

    const summary = idx.getSummary();
    expect(summary.loaded).toBe(true);
    expect(summary.superGraphThresholdExceeded).toBe(false);

    const collectedNodes: CompactMacroNode[] = [];
    const collectedEdges: CompactMacroEdge[] = [];
    let cursor: string | null | undefined = undefined;
    let pages = 0;

    do {
      const page = idx.getMacroPage({ cursor: cursor ?? undefined, limit: 600 });
      pages += 1;
      expect(page.mode).toBe('full');
      const serializedBytes = textEncoder.encode(JSON.stringify(page)).length;
      expect(serializedBytes).toBeLessThan(512_000);

      collectedNodes.push(...page.nodes);
      collectedEdges.push(...page.edges);
      cursor = page.nextCursor;
    } while (cursor && pages < 100);

    expect(cursor).toBeNull();
    expect(pages).toBeGreaterThan(1);
    expect(collectedNodes).toHaveLength(raw.nodes.length);
    expect(collectedEdges).toHaveLength(raw.links.length);

    const uniqueNodeIds = new Set(collectedNodes.map((n) => n.id));
    expect(uniqueNodeIds.size).toBe(4500);
  });

  it('automatically switches to supergraph mode above 5,000 nodes', () => {
    const raw = buildSyntheticGraph(5200, 15);
    const idx = GraphIndex.fromRawText(JSON.stringify(raw), null, {
      workspaceId: 'stress-5200',
      workspaceName: 'stress-5200',
      graphPath: null
    });

    const summary = idx.getSummary();
    expect(summary.loaded).toBe(true);
    expect(summary.superGraphThresholdExceeded).toBe(true);

    const macro = idx.getMacroPage({});
    expect(macro.mode).toBe('supergraph');
    expect(macro.nextCursor).toBeNull();
    expect(macro.nodes).toHaveLength(15);
    expect(macro.nodes.every((n) => n.t === 'community')).toBe(true);
    expect(macro.edges.length).toBeGreaterThan(0);
  });

  it('caps large summaries (<= 150 communities) and supergraphs (<= 200 spiral nodes) under 450 KB', () => {
    const raw = buildSyntheticGraph(6000, 300);
    const idx = GraphIndex.fromRawText(JSON.stringify(raw), null, {
      workspaceId: 'stress-6000-300',
      workspaceName: 'stress-6000-300',
      graphPath: null
    });

    const summary = idx.getSummary();
    expect(summary.stats.communities).toBe(300);
    expect(summary.communities).toHaveLength(150);
    expect(textEncoder.encode(JSON.stringify(summary)).length).toBeLessThan(200_000);

    const macro = idx.getMacroPage({});
    expect(macro.mode).toBe('supergraph');
    expect(macro.nodes).toHaveLength(150);
    expect(macro.nodes[0].x).toBe(0);
    expect(macro.nodes[0].y).toBe(0);
    expect(textEncoder.encode(JSON.stringify(macro)).length).toBeLessThan(450_000);
  });

  it('prefers code symbols for defaultFocusNodeId and filters by language and folder', () => {
    const polyglot: RawGraphJson = {
      nodes: [
        { id: 'ref_react', label: 'react', community: 0, file_type: 'concept', source_file: 'package.json' },
        { id: 'py_a', label: 'run_api()', community: 1, file_type: 'code', source_file: 'api/app.py', source_location: 'L12' },
        { id: 'py_b', label: 'load_db()', community: 1, file_type: 'code', source_file: 'api/db.py', source_location: 'L5' },
        { id: 'js_1', label: 'App', community: 0, file_type: 'code', source_file: 'src/App.jsx', source_location: 'L1' },
        { id: 'js_2', label: 'Chart', community: 0, file_type: 'code', source_file: 'src/Chart.jsx', source_location: 'L1' },
        { id: 'js_3', label: 'Card', community: 0, file_type: 'code', source_file: 'src/Card.jsx', source_location: 'L1' }
      ],
      links: [
        { source: 'js_1', target: 'ref_react', relation: 'imports', confidence: 'EXTRACTED' },
        { source: 'js_2', target: 'ref_react', relation: 'imports', confidence: 'EXTRACTED' },
        { source: 'js_3', target: 'ref_react', relation: 'imports', confidence: 'EXTRACTED' },
        { source: 'py_a', target: 'py_b', relation: 'calls', confidence: 'EXTRACTED' }
      ]
    };

    const idx = GraphIndex.fromRawText(JSON.stringify(polyglot), null, {
      workspaceId: 'polyglot',
      workspaceName: 'polyglot',
      graphPath: null
    });

    const all = idx.getSummary();
    expect(all.defaultFocusNodeId).toBe('py_a');
    expect(all.availableLanguages?.map((l) => l.id)).toContain('python');
    expect(all.availableFolders?.map((f) => f.id)).toContain('api');

    const pySummary = idx.getSummary({ language: 'python' });
    expect(pySummary.stats.nodes).toBe(2);
    expect(pySummary.gods.every((g) => g.sourceFile?.endsWith('.py'))).toBe(true);
    expect(pySummary.defaultFocusNodeId).toBe('py_a');

    const apiMacro = idx.getMacroPage({ folder: 'api' });
    expect(apiMacro.mode).toBe('full');
    expect(apiMacro.nodes).toHaveLength(2);
    expect(apiMacro.nodes.every((n) => n.f?.startsWith('api/'))).toBe(true);

    const pySearch = idx.search({ query: '', language: 'python' });
    expect(pySearch.total).toBe(2);
    expect(pySearch.hits.every((h) => h.sourceFile?.endsWith('.py'))).toBe(true);
  });

  it('returns structured error from runGraphifySync when binary is missing', async () => {
    const prev = process.env.GRAPHIFY_BIN;
    process.env.GRAPHIFY_BIN = '/nonexistent/graphify-cli-missing';
    try {
      const res = await runGraphifySync(REPO_ROOT, 'extract');
      expect(res.ok).toBe(false);
      expect(res.mode).toBe('extract');
      expect(res.error).toContain('graphify CLI not found');
    } finally {
      if (prev === undefined) delete process.env.GRAPHIFY_BIN;
      else process.env.GRAPHIFY_BIN = prev;
    }
  });

  it('emits hex colors for all communities and 2D-distributed coordinates above 2500 nodes', () => {
    const raw = buildSyntheticGraph(2800, 40);
    const idx = GraphIndex.fromRawText(JSON.stringify(raw), null, {
      workspaceId: 'hex-2800',
      workspaceName: 'hex-2800',
      graphPath: null
    });

    const summary = idx.getSummary();
    expect(summary.communities).toHaveLength(40);
    expect(summary.communities.every((c) => /^#[0-9a-f]{6}$/i.test(c.color))).toBe(true);

    const macro = idx.getMacroPage({ limit: 1500 });
    const commGroups = new Map<string, Array<{ x: number; y: number }>>();
    for (const n of macro.nodes) {
      const list = commGroups.get(n.c) ?? [];
      list.push({ x: n.x, y: n.y });
      commGroups.set(n.c, list);
    }
    expect(commGroups.size).toBeGreaterThan(10);
    // Each community should have internal 2D spread (not collapsed to a single point)
    const firstGroup = Array.from(commGroups.values())[0];
    const xs = new Set(firstGroup.map((p) => Math.round(p.x)));
    const ys = new Set(firstGroup.map((p) => Math.round(p.y)));
    expect(xs.size).toBeGreaterThan(3);
    expect(ys.size).toBeGreaterThan(3);
  });
});

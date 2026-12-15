import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { PromptTemplateId, RawGraphJson } from '@graphify-studio/protocol';
import {
  buildContextPacket,
  GraphIndex,
  NAV_BRIDGE_FILE,
  readNavSignal,
  sanitizeNavPayload,
  writeNavSignal
} from '../src/index.js';

function createFixtureIndex(): GraphIndex {
  const raw: RawGraphJson = {
    nodes: [
      {
        id: 'api_router',
        label: 'RpcRouter',
        community: 0,
        file_type: 'code',
        source_file: 'src/api/router.ts',
        source_location: 'L24',
        _callable: true
      },
      {
        id: 'api_auth',
        label: 'verifyToken',
        community: 0,
        file_type: 'code',
        source_file: 'src/api/auth.ts',
        source_location: 'L12',
        _callable: true
      },
      {
        id: 'core_store',
        label: 'GraphStore',
        community: 1,
        file_type: 'code',
        source_file: 'src/core/store.ts',
        source_location: 'L40',
        _callable: true
      },
      {
        id: 'core_loader',
        label: 'loadGraph',
        community: 1,
        file_type: 'code',
        source_file: 'src/core/loader.ts',
        source_location: 'L18',
        _callable: true
      },
      {
        id: 'test_router',
        label: 'testRouterDispatch',
        community: 2,
        file_type: 'code',
        source_file: 'tests/router.test.ts',
        source_location: 'L10',
        _callable: true
      }
    ],
    links: [
      { source: 'api_router', target: 'api_auth', relation: 'calls', confidence: 'EXTRACTED' },
      { source: 'api_auth', target: 'api_router', relation: 'imports', confidence: 'EXTRACTED' },
      { source: 'api_router', target: 'core_store', relation: 'calls', confidence: 'EXTRACTED' },
      { source: 'core_store', target: 'core_loader', relation: 'calls', confidence: 'EXTRACTED' },
      { source: 'core_loader', target: 'core_store', relation: 'imports', confidence: 'EXTRACTED' },
      { source: 'test_router', target: 'api_router', relation: 'tests', confidence: 'EXTRACTED' },
      {
        source: 'api_auth',
        target: 'core_loader',
        relation: 'semantically_similar_to',
        confidence: 'INFERRED',
        context: 'Shared workspace path validation'
      }
    ]
  };

  return GraphIndex.fromRawText(JSON.stringify(raw), null, {
    workspaceId: 'ws-packet',
    workspaceName: 'packet-fixture',
    graphPath: null
  });
}

describe('buildContextPacket', () => {
  const index = createFixtureIndex();

  it('builds a node context packet with incoming/outgoing symbols and scope metadata', () => {
    const packet = buildContextPacket(index, {
      workspaceId: 'ws-packet',
      kind: 'node',
      nodeId: 'api_router',
      language: 'typescript',
      folder: 'src'
    });

    expect(packet.title).toBe('Symbol: RpcRouter');
    expect(packet.tokenEstimate).toBeGreaterThan(0);
    expect(packet.nodeCount).toBeGreaterThan(1);
    expect(packet.fileCount).toBeGreaterThanOrEqual(3);
    expect(packet.markdown).toContain('## Graphify Context: `RpcRouter`');
    expect(packet.markdown).toContain('`src/api/router.ts:L24`');
    expect(packet.markdown).toContain('lang=typescript');
    expect(packet.markdown).toContain('folder=src/');
    expect(packet.markdown).toContain('Incoming (');
    expect(packet.markdown).toContain('Outgoing (');
  });

  it('handles missing nodes gracefully and defaults omitted nodeId to defaultFocusNodeId', () => {
    const missing = buildContextPacket(index, {
      kind: 'node',
      nodeId: 'does_not_exist'
    });
    expect(missing.title).toBe('Node Not Found');
    expect(missing.nodeCount).toBe(0);
    expect(missing.fileCount).toBe(0);
    expect(missing.tokenEstimate).toBeGreaterThan(0);
    expect(missing.markdown).toContain('No matching symbol found.');

    const fallback = buildContextPacket(index, { kind: 'node' });
    expect(fallback.nodeCount).toBeGreaterThan(0);
    expect(fallback.tokenEstimate).toBeGreaterThan(0);
  });

  it('builds subgraph packets for both ego and blast modes', () => {
    const ego = buildContextPacket(index, {
      kind: 'subgraph',
      subgraphMode: 'ego',
      nodeId: 'api_router',
      depth: 2
    });
    expect(ego.title).toBe('EGO: RpcRouter');
    expect(ego.tokenEstimate).toBeGreaterThan(0);
    expect(ego.nodeCount).toBeGreaterThanOrEqual(4);
    expect(ego.fileCount).toBeGreaterThanOrEqual(3);
    expect(ego.markdown).toContain('## Graphify Context: EGO for `RpcRouter`');
    expect(ego.markdown).toContain('Hop 1');
    expect(ego.markdown).toContain('Tests exercising target');
    expect(ego.markdown).toContain('testRouterDispatch');

    const blast = buildContextPacket(index, {
      kind: 'subgraph',
      subgraphMode: 'blast',
      nodeId: 'core_store',
      depth: 2
    });
    expect(blast.title).toBe('BLAST: GraphStore');
    expect(blast.tokenEstimate).toBeGreaterThan(0);
    expect(blast.nodeCount).toBeGreaterThanOrEqual(3);
    expect(blast.fileCount).toBeGreaterThanOrEqual(2);
    expect(blast.markdown).toContain('## Graphify Context: BLAST for `GraphStore`');
    expect(blast.markdown).toContain('affected');
  });

  it('builds community context packets including top symbols and cross-community bridges', () => {
    const summary = index.getSummary();
    const commId = summary.communities[0]!.id;
    const packet = buildContextPacket(index, {
      kind: 'community',
      communityId: commId
    });

    expect(packet.title).toContain('Community:');
    expect(packet.tokenEstimate).toBeGreaterThan(0);
    expect(packet.nodeCount).toBeGreaterThan(0);
    expect(packet.fileCount).toBeGreaterThan(0);
    expect(packet.markdown).toContain('Metrics:');
    expect(packet.markdown).toContain('Top Symbols');
    expect(packet.markdown).toContain('Cross-Community Bridges');
  });

  it('builds cycle context packets enumerating files and symbols in the cycle', () => {
    const packet = buildContextPacket(index, {
      kind: 'cycle',
      cycleFiles: ['src/api/router.ts', 'src/api/auth.ts', 'src/api/router.ts']
    });

    expect(packet.title).toBe('Import Cycle (2 hops)');
    expect(packet.tokenEstimate).toBeGreaterThan(0);
    expect(packet.nodeCount).toBe(2);
    expect(packet.fileCount).toBe(2);
    expect(packet.markdown).toContain(
      '## Graphify Context: Circular Import (src/api/router.ts -> src/api/auth.ts -> src/api/router.ts)'
    );
    expect(packet.markdown).toContain('`RpcRouter`');
    expect(packet.markdown).toContain('`verifyToken`');
  });

  it('builds surprise context packets for inferred bridges', () => {
    const summary = index.getSummary();
    const surprise = summary.surprises[0]!;
    const packet = buildContextPacket(index, {
      kind: 'surprise',
      surprise
    });

    expect(packet.title).toBe(`Surprise: ${surprise.source} -> ${surprise.target}`);
    expect(packet.tokenEstimate).toBeGreaterThan(0);
    expect(packet.nodeCount).toBe(2);
    expect(packet.fileCount).toBe(2);
    expect(packet.markdown).toContain('## Graphify Context: Inferred Bridge');
    expect(packet.markdown).toContain(surprise.relation);
    expect(packet.markdown).toContain(surprise.why);
  });

  it('builds pinned context packets with multi-node connecting path tracing', () => {
    const packet = buildContextPacket(index, {
      kind: 'pinned',
      nodeIds: ['test_router', 'api_router', 'core_loader']
    });

    expect(packet.title).toBe('Pinned Basket (3 symbols)');
    expect(packet.tokenEstimate).toBeGreaterThan(0);
    expect(packet.nodeCount).toBe(3);
    expect(packet.fileCount).toBeGreaterThanOrEqual(3);
    expect(packet.markdown).toContain('## Graphify Context: Pinned Symbols (3)');
    expect(packet.markdown).toContain('Connecting Paths:');
    expect(packet.markdown).toContain('`testRouterDispatch` ↔ `RpcRouter`:');
    expect(packet.markdown).toContain('`RpcRouter` ↔ `loadGraph`:');
    expect(packet.markdown).toContain('->');
  });

  it('prepends the prompt template prefix for every template and omits it for none', () => {
    const templates: Array<{ id: Exclude<PromptTemplateId, 'none'>; snippet: string }> = [
      { id: 'explain', snippet: 'Explain how this code works' },
      { id: 'refactor', snippet: 'Propose a clean refactor' },
      { id: 'break-cycle', snippet: 'Break this circular dependency cleanly' },
      { id: 'tests', snippet: 'Write focused unit tests' },
      { id: 'trace', snippet: 'Trace the data and control flow' }
    ];

    for (const tpl of templates) {
      const res = buildContextPacket(index, {
        kind: 'node',
        nodeId: 'api_router',
        promptTemplate: tpl.id
      });
      expect(res.tokenEstimate).toBeGreaterThan(0);
      expect(res.markdown.startsWith(tpl.snippet)).toBe(true);
      expect(res.markdown).toContain('\n\n## Graphify Context: `RpcRouter`');
    }

    const noneRes = buildContextPacket(index, {
      kind: 'node',
      nodeId: 'api_router',
      promptTemplate: 'none'
    });
    expect(noneRes.markdown.startsWith('## Graphify Context: `RpcRouter`')).toBe(true);
  });
});

describe('nav-bridge sanitizeNavPayload, writeNavSignal, and readNavSignal', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('exports NAV_BRIDGE_FILE inside OS temp directory', () => {
    expect(path.basename(NAV_BRIDGE_FILE)).toBe('graphify-studio-nav.json');
  });

  it('drops invalid lens/dagMode/empty fields and preserves valid payload fields', () => {
    expect(sanitizeNavPayload(null)).toBeNull();
    expect(sanitizeNavPayload('bad')).toBeNull();

    const oversizedHighlights = Array.from({ length: 65 }, (_, i) => (i % 2 === 0 ? `n_${i}` : ''));
    const longNote = 'x'.repeat(300);

    const sanitized = sanitizeNavPayload({
      workspaceId: 'ws-1',
      lens: 'invalid-lens',
      dagMode: 'unknown-mode',
      nodeId: 'n_idx',
      targetNodeId: '',
      communityId: '3',
      language: null,
      folder: 'src',
      highlightIds: oversizedHighlights,
      note: longNote
    });

    expect(sanitized).toEqual({
      workspaceId: 'ws-1',
      nodeId: 'n_idx',
      communityId: '3',
      language: null,
      folder: 'src',
      highlightIds: oversizedHighlights.filter((id) => id.length > 0).slice(0, 50),
      note: 'x'.repeat(240)
    });
    expect(sanitized?.lens).toBeUndefined();
    expect(sanitized?.dagMode).toBeUndefined();
    expect(sanitized?.targetNodeId).toBeUndefined();

    const valid = sanitizeNavPayload({
      lens: 'dag',
      dagMode: 'blast',
      language: 'python',
      folder: null
    });
    expect(valid).toEqual({
      lens: 'dag',
      dagMode: 'blast',
      language: 'python',
      folder: null
    });
  });

  it('writes and reads sanitized nav signals using a temp file path', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-nav-test-'));
    tempDirs.push(tmpDir);
    const navFile = path.join(tmpDir, 'nested', 'nav.json');

    expect(readNavSignal(navFile)).toBeNull();

    const written = writeNavSignal(
      {
        workspaceId: 'ws-2',
        lens: 'radar',
        dagMode: 'path',
        nodeId: 'n1',
        targetNodeId: 'n2',
        note: 'Focused from test'
      },
      navFile
    );

    expect(typeof written.ts).toBe('number');
    expect(fs.existsSync(navFile)).toBe(true);

    const readBack = readNavSignal(navFile);
    expect(readBack).not.toBeNull();
    expect(readBack?.ts).toBe(written.ts);
    expect(readBack?.payload).toEqual({
      workspaceId: 'ws-2',
      lens: 'radar',
      dagMode: 'path',
      nodeId: 'n1',
      targetNodeId: 'n2',
      note: 'Focused from test'
    });

    // Drops invalid lens/dagMode on write and read
    fs.writeFileSync(
      navFile,
      JSON.stringify({
        ts: Date.now(),
        payload: { lens: 'bogus', dagMode: 'bogus', nodeId: 'kept' }
      }),
      'utf8'
    );
    const cleanedRead = readNavSignal(navFile);
    expect(cleanedRead?.payload).toEqual({ nodeId: 'kept' });

    // Returns null for malformed JSON or non-finite ts
    fs.writeFileSync(navFile, '{bad', 'utf8');
    expect(readNavSignal(navFile)).toBeNull();

    fs.writeFileSync(navFile, JSON.stringify({ ts: 'nan', payload: { nodeId: 'a' } }), 'utf8');
    expect(readNavSignal(navFile)).toBeNull();
  });
});

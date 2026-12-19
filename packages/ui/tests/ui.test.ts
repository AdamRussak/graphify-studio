// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import ELK from 'elkjs/lib/elk.bundled.js';
import {
  createDevBridge,
  createOrcaBridge,
  createVscodeBridge,
  detectHostBridge,
  detectSurface
} from '../src/bridge/index.js';
import { serializeDagToSvg } from '../src/utils/exportHelpers.js';
import { applyElkLayout, toFlowElements } from '../src/utils/flowTransform.js';
import { applyThemeMode } from '../src/utils/theme.js';
import { selectInitialWorkspaceId } from '../src/utils/workspace.js';

describe('devBridge RPC methods', () => {
  it('serves workspaces, summary, macroPage, subgraphs, nodeDetail, search, reload, and editor.open', async () => {
    const bridge = createDevBridge('panel');
    expect(bridge.hostKind).toBe('dev');
    expect(bridge.surface).toBe('panel');

    const workspaces = await bridge.request('workspaces.list', {});
    expect(workspaces.length).toBeGreaterThanOrEqual(2);
    expect(workspaces[0].hasGraph).toBe(true);

    const summary = await bridge.request('graph.summary', { workspaceId: workspaces[0].id });
    expect(summary.loaded).toBe(true);
    expect(summary.stats.nodes).toBeGreaterThan(5);
    expect(summary.communities.length).toBeGreaterThanOrEqual(3);
    expect(summary.gods.length).toBeGreaterThan(0);
    expect(summary.cycles.length).toBeGreaterThan(0);
    expect(summary.surprises.length).toBeGreaterThan(0);

    const macro = await bridge.request('graph.macroPage', { workspaceId: workspaces[0].id });
    expect(macro.mode).toBe('full');
    expect(macro.nextCursor).toBeNull();
    expect(macro.nodes.length).toBe(summary.stats.nodes);

    const ego = await bridge.request('graph.subgraph', { mode: 'ego', nodeId: 'n_idx', depth: 2 });
    expect(ego.nodes.some((n) => n.id === 'n_idx' && n.role === 'focus')).toBe(true);
    expect(ego.edges.length).toBeGreaterThan(0);

    const blast = await bridge.request('graph.subgraph', { mode: 'blast', nodeId: 'n_page', depth: 2 });
    expect(blast.nodes.some((n) => n.role === 'affected')).toBe(true);

    const comm = await bridge.request('graph.subgraph', { mode: 'community', communityId: '0' });
    expect(comm.nodes.every((n) => n.community === '0' || n.role === 'bridge')).toBe(true);

    const path = await bridge.request('graph.subgraph', {
      mode: 'path',
      nodeId: 'n_test1',
      targetNodeId: 'n_gw'
    });
    expect(path.nodes.some((n) => n.id === 'n_test1')).toBe(true);
    expect(path.nodes.some((n) => n.id === 'n_gw')).toBe(true);

    const detail = await bridge.request('graph.nodeDetail', { id: 'n_idx' });
    expect(detail).not.toBeNull();
    expect(detail?.label).toBe('GraphIndex');
    expect(Object.keys(detail!.outgoing).length).toBeGreaterThan(0);

    const searchRes = await bridge.request('graph.search', { query: 'GraphIndex' });
    expect(searchRes.hits[0]?.id).toBe('n_idx');

    const reloaded = await bridge.request('graph.reload', { workspaceId: workspaces[1].id });
    expect(reloaded.freshness.isStale).toBe(true);

    const opened = await bridge.request('editor.open', { sourceFile: 'src/core/index-engine.ts', line: 132 });
    expect(opened.copiedLocation).toBe('src/core/index-engine.ts:132');
  });

  it('supports context.build, chat.targets, chat.send, agent.launch, and graph.navigate on devBridge', async () => {
    const bridge = createDevBridge('panel');
    expect(bridge.capabilities.chatSend).toBe(true);
    expect(bridge.capabilities.agentLaunch).toBe(true);

    const nodePkt = await bridge.request('context.build', {
      kind: 'node',
      nodeId: 'n_idx',
      promptTemplate: 'explain'
    });
    expect(nodePkt.title).toBe('Symbol: GraphIndex');
    expect(nodePkt.tokenEstimate).toBeGreaterThan(0);
    expect(nodePkt.nodeCount).toBeGreaterThan(1);
    expect(nodePkt.fileCount).toBeGreaterThanOrEqual(1);
    expect(nodePkt.markdown).toContain('Explain how this code works');
    expect(nodePkt.markdown).toContain('## Graphify Context: `GraphIndex`');

    const subPkt = await bridge.request('context.build', {
      kind: 'subgraph',
      subgraphMode: 'blast',
      nodeId: 'n_page',
      depth: 2
    });
    expect(subPkt.title).toContain('BLAST:');
    expect(subPkt.nodeCount).toBeGreaterThan(1);

    const commPkt = await bridge.request('context.build', {
      kind: 'community',
      communityId: '0'
    });
    expect(commPkt.title).toContain('Community:');
    expect(commPkt.nodeCount).toBeGreaterThan(0);

    const cyclePkt = await bridge.request('context.build', {
      kind: 'cycle',
      cycleFiles: ['src/core/index-engine.ts', 'src/core/loader.ts', 'src/core/index-engine.ts'],
      promptTemplate: 'break-cycle'
    });
    expect(cyclePkt.title).toBe('Import Cycle (2 hops)');
    expect(cyclePkt.fileCount).toBe(2);
    expect(cyclePkt.markdown).toContain('Break this circular dependency');

    const summary = await bridge.request('graph.summary', {});
    const surprisePkt = await bridge.request('context.build', {
      kind: 'surprise',
      surprise: summary.surprises[0]
    });
    expect(surprisePkt.nodeCount).toBe(2);

    const pinnedPkt = await bridge.request('context.build', {
      kind: 'pinned',
      nodeIds: ['n_test1', 'n_page', 'n_idx'],
      promptTemplate: 'trace'
    });
    expect(pinnedPkt.title).toBe('Pinned Basket (3 symbols)');
    expect(pinnedPkt.markdown).toContain('Connecting Paths:');

    const targets = await bridge.request('chat.targets', {});
    expect(targets.length).toBeGreaterThanOrEqual(2);
    expect(targets.some((t) => t.kind === 'agent')).toBe(true);
    expect(targets.some((t) => t.kind === 'terminal')).toBe(true);

    const sent = await bridge.request('chat.send', {
      targetId: targets[0].id,
      text: nodePkt.markdown,
      enter: true
    });
    expect(sent.ok).toBe(true);
    expect(sent.delivery).toBe('terminal');
    expect(sent.targetLabel).toBe(targets[0].label);

    const launched = await bridge.request('agent.launch', {
      agent: 'claude',
      prompt: nodePkt.markdown
    });
    expect(launched.ok).toBe(true);
    expect(launched.terminalId).toBe('term-dev-1');

    const navEvents: Array<{ type: string; payload?: unknown }> = [];
    const unsub = bridge.onEvent((ev) => {
      if (ev.type === 'graph.navigate') navEvents.push(ev);
    });
    const navRes = await bridge.request('graph.navigate', {
      lens: 'dag',
      dagMode: 'blast',
      nodeId: 'n_idx',
      note: 'Navigated from dev test'
    });
    expect(navRes.ok).toBe(true);
    expect(navEvents).toEqual([
      {
        type: 'graph.navigate',
        payload: {
          lens: 'dag',
          dagMode: 'blast',
          nodeId: 'n_idx',
          note: 'Navigated from dev test'
        }
      }
    ]);
    unsub();
  });

  it('rebuilds summary when rawGraphText is supplied in editor mode', async () => {
    const bridge = createDevBridge('editor');
    const raw = JSON.stringify({
      nodes: [
        { id: 'x1', label: 'FirstFn', community: 0, source_file: 'a.ts', source_location: 'L1' },
        { id: 'x2', label: 'SecondFn', community: 0, source_file: 'b.ts', source_location: 'L5' }
      ],
      links: [{ source: 'x1', target: 'x2', relation: 'calls', confidence: 'EXTRACTED' }]
    });
    const summary = await bridge.request('graph.summary', { rawGraphText: raw });
    expect(summary.loaded).toBe(true);
    expect(summary.stats.nodes).toBe(2);
    expect(summary.stats.links).toBe(1);
  });
});

describe('detectHostBridge & host bridge adapters', () => {
  afterEach(() => {
    delete window.orca;
    delete window.acquireVsCodeApi;
    document.body.innerHTML = '';
  });

  it('falls back to devBridge when no host API is present and detects surface from #root', () => {
    const root = document.createElement('div');
    root.id = 'root';
    root.dataset.surface = 'editor';
    document.body.appendChild(root);

    expect(detectSurface()).toBe('editor');
    const bridge = detectHostBridge();
    expect(bridge.hostKind).toBe('dev');
    expect(bridge.surface).toBe('editor');
  });

  it('detects Orca host, triggers editor document handshake, and maps theme events', async () => {
    const docGet = vi.fn().mockResolvedValue('{"nodes":[],"links":[]}');
    const saveAs = vi.fn().mockResolvedValue({ status: 'saved' });
    let themeCb: ((payload: unknown) => void) | undefined;
    let pluginNavCb: ((payload: unknown) => void) | undefined;

    window.orca = {
      plugin: {
        request: vi.fn().mockResolvedValue([]),
        on: vi.fn((ev, cb) => {
          if (ev === 'graph.navigate') pluginNavCb = cb;
          return () => {};
        })
      },
      on: vi.fn((ev, cb) => {
        if (ev === 'theme') themeCb = cb;
        return () => {};
      }),
      files: { saveAs },
      document: { get: docGet }
    };

    const bridge = detectHostBridge('editor');
    expect(bridge.hostKind).toBe('orca');
    expect(bridge.capabilities.chatSend).toBe(true);
    expect(bridge.capabilities.agentLaunch).toBe(true);
    expect(docGet).toHaveBeenCalledTimes(1);
    expect(await bridge.getInitialDocument?.()).toBe('{"nodes":[],"links":[]}');

    const events: string[] = [];
    const navPayloads: unknown[] = [];
    const unsub = bridge.onEvent((ev) => {
      if (ev.type === 'theme.changed') events.push(ev.mode);
      if (ev.type === 'graph.navigate') navPayloads.push(ev.payload);
    });
    themeCb?.('light');
    pluginNavCb?.({ type: 'graph.navigate', payload: { lens: 'dag', nodeId: 'n_idx' } });
    pluginNavCb?.({ lens: 'radar', note: 'Direct payload' });
    expect(events).toEqual(['light']);
    expect(navPayloads).toEqual([
      { lens: 'dag', nodeId: 'n_idx' },
      { lens: 'radar', note: 'Direct payload' }
    ]);
    unsub();

    const exportRes = await bridge.saveExport({
      filename: 'map.png',
      mimeType: 'image/png',
      content: 'AQID',
      encoding: 'base64'
    });
    expect(exportRes.saved).toBe(true);
    // Issue #8: Orca's saveAs takes `data`; a base64 payload is decoded to bytes.
    const saveOptions = saveAs.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(saveOptions.suggestedName).toBe('map.png');
    expect(saveOptions.mimeType).toBe('image/png');
    expect('content' in saveOptions).toBe(false);
    expect('encoding' in saveOptions).toBe(false);
    const data = saveOptions.data as ArrayBuffer | Uint8Array;
    const bytes = ArrayBuffer.isView(data)
      ? Array.from(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
      : Array.from(new Uint8Array(data));
    expect(bytes).toEqual([1, 2, 3]);

    const reqSpy = window.orca.plugin.request as ReturnType<typeof vi.fn>;
    await bridge.request('graph.subgraph', {
      workspaceId: 'ws-1',
      mode: 'ego',
      nodeId: 'n1',
      targetNodeId: undefined,
      communityId: undefined,
      relations: undefined,
      depth: 2
    });
    const forwardedInput = reqSpy.mock.calls[0]?.[1] as Record<string, unknown>;
    expect('targetNodeId' in forwardedInput).toBe(false);
    expect('communityId' in forwardedInput).toBe(false);
    expect('relations' in forwardedInput).toBe(false);
    expect(forwardedInput).toEqual({
      workspaceId: 'ws-1',
      mode: 'ego',
      nodeId: 'n1',
      depth: 2
    });

    await bridge.request('graph.sync', { workspaceId: 'ws-1', mode: 'update' });
    expect(reqSpy.mock.calls[1]?.[2]).toEqual({ timeoutMs: 120_000 });
  });

  it('creates VS Code bridge that acquires API once and correlates RPC responses', async () => {
    const posted: Array<Record<string, unknown>> = [];
    const acquire = vi.fn(() => ({
      postMessage: (msg: unknown) => {
        const record = msg as Record<string, unknown>;
        posted.push(record);
        if (record.type === 'rpc') {
          window.dispatchEvent(
            new MessageEvent('message', {
              data: {
                type: 'rpc-result',
                id: record.id,
                result: [{ id: 'ws1', name: 'Workspace', path: '/ws', hasGraph: true }]
              }
            })
          );
        } else if (record.type === 'save-export') {
          window.dispatchEvent(
            new MessageEvent('message', {
              data: {
                type: 'rpc-result',
                id: record.id,
                result: { saved: true }
              }
            })
          );
        }
      }
    }));

    const bridge = createVscodeBridge(acquire, 'panel');
    expect(bridge.hostKind).toBe('vscode');
    expect(bridge.capabilities.lineJump).toBe(true);
    expect(bridge.capabilities.chatSend).toBe(true);
    expect(bridge.capabilities.agentLaunch).toBe(true);

    const navEvents: unknown[] = [];
    const unsub = bridge.onEvent((ev) => {
      if (ev.type === 'graph.navigate') navEvents.push(ev.payload);
    });
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'event',
          event: { type: 'graph.navigate', payload: { lens: 'dag', nodeId: 'n_gw' } }
        }
      })
    );
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'graph.navigate',
          payload: { lens: 'map', nodeId: 'n_idx', note: 'Direct message' }
        }
      })
    );
    expect(navEvents).toEqual([
      { lens: 'dag', nodeId: 'n_gw' },
      { lens: 'map', nodeId: 'n_idx', note: 'Direct message' }
    ]);
    unsub();

    const res = await bridge.request('workspaces.list', {});
    expect(res).toHaveLength(1);
    expect(posted[0].type).toBe('rpc');
    expect(posted[0].method).toBe('workspaces.list');

    const saveRes = await bridge.saveExport({
      filename: 'dag.svg',
      mimeType: 'image/svg+xml',
      content: '<svg />',
      encoding: 'utf8'
    });
    expect(saveRes.saved).toBe(true);
    expect(posted[1].type).toBe('save-export');
    expect((posted[1].payload as Record<string, unknown>).filename).toBe('dag.svg');
    expect(acquire).toHaveBeenCalledTimes(1);
  });
});

describe('Flow DAG transform, ELK layout, SVG export, and theme helper', () => {
  it('transforms SubgraphResult into React Flow elements, computes ELK layout, and exports clean SVG', async () => {
    const dev = createDevBridge('panel');
    const sub = await dev.request('graph.subgraph', { mode: 'ego', nodeId: 'n_idx', depth: 2 });

    const bundle = toFlowElements(
      sub,
      { '0': '#38bdf8', '1': '#34d399' },
      {
        onInspect: () => {},
        onOpenEditor: () => {},
        onCenter: () => {}
      }
    );

    expect(bundle.nodes.length).toBe(sub.nodes.length);
    expect(bundle.edges.length).toBe(sub.edges.length);
    expect(bundle.elkGraph.layoutOptions?.['elk.direction']).toBe('RIGHT');

    const elk = new ELK();
    const laidOut = await elk.layout(bundle.elkGraph);
    const positioned = applyElkLayout(bundle.nodes, laidOut);
    expect(positioned.every((n) => Number.isFinite(n.position.x) && Number.isFinite(n.position.y))).toBe(
      true
    );

    const svg = serializeDagToSvg(positioned, bundle.edges, 'Test DAG');
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg).toContain('GraphIndex');
    const withoutXmlns = svg.replace('xmlns="http://www.w3.org/2000/svg"', '');
    expect(withoutXmlns).not.toContain('http://');
    expect(withoutXmlns).not.toContain('https://');
  });

  it('applies light and dark theme classes cleanly', () => {
    applyThemeMode('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.body.classList.contains('vscode-light')).toBe(true);

    applyThemeMode('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.body.classList.contains('vscode-dark')).toBe(true);
  });

  it('selectInitialWorkspaceId stays on the focused workspace even when it has no graph yet', () => {
    const picked = selectInitialWorkspaceId([
      { id: 'focused-no-graph', name: 'NewRepo (main)', path: '/tmp/new', hasGraph: false },
      { id: 'other-has-graph', name: 'OldRepo (main)', path: '/tmp/old', hasGraph: true }
    ]);
    expect(picked).toBe('focused-no-graph');
  });
});

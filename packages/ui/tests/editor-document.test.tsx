// @vitest-environment jsdom
// Issue #3 (symptom b): the custom editor opened on a graph.json (including a
// `\\wsl.localhost\...` path) must render that file, and must never fall back to the
// workspace lookup, which fails with "No workspace is open" when the workspace lives in a
// WSL/SSH runtime the worker cannot list.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GraphifyHostEvent, GraphSummary, HostBridge } from '@graphify-studio/protocol';
import { createDevBridge, createOrcaBridge } from '../src/bridge/index.js';

vi.mock('../src/components/SigmaMapLens.js', () => ({ SigmaMapLens: () => null }));
vi.mock('../src/components/FlowDagLens.js', () => ({ FlowDagLens: () => null }));
vi.mock('../src/components/RadarLens.js', () => ({ RadarLens: () => null }));

const GRAPH_TEXT = JSON.stringify({
  nodes: [{ id: 'a', label: 'a', community: '0', file_type: 'code', source_file: 'src/a.ts' }],
  links: []
});

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

type DocHandler = (doc: unknown) => void;

function textDoc(text: string, version = 1) {
  return { version, readOnly: false, content: { kind: 'text', text } };
}

describe('orcaBridge editor document (issue #3)', () => {
  it('S8: resolves getInitialDocument from onDidChange when document.get() first returns empty content', async () => {
    let docHandler: DocHandler | undefined;
    const orca = {
      plugin: { request: vi.fn().mockResolvedValue(null), on: vi.fn(() => () => {}) },
      document: {
        get: vi.fn().mockResolvedValue(textDoc('', 0)),
        // Real Orca API: replays the current document, then each later one; returns a Disposable.
        onDidChange: vi.fn((handler: DocHandler) => {
          docHandler = handler;
          return { dispose: () => {} };
        })
      }
    };

    const bridge = createOrcaBridge(orca as never, 'editor');
    const pending = bridge.getInitialDocument!();
    await tick();
    docHandler?.(textDoc(GRAPH_TEXT, 1));

    const result = await Promise.race([pending, tick(200).then(() => 'timed out')]);
    expect(result).toBe(GRAPH_TEXT);
  });

  it('S8: resolves getInitialDocument from onDidChange when document.get() rejects', async () => {
    let docHandler: DocHandler | undefined;
    const orca = {
      plugin: { request: vi.fn().mockResolvedValue(null), on: vi.fn(() => () => {}) },
      document: {
        get: vi.fn().mockRejectedValue(Object.assign(new Error('timeout'), { code: 'timeout' })),
        onDidChange: vi.fn((handler: DocHandler) => {
          docHandler = handler;
          return { dispose: () => {} };
        })
      }
    };

    const bridge = createOrcaBridge(orca as never, 'editor');
    const pending = bridge.getInitialDocument!();
    await tick();
    docHandler?.(textDoc(GRAPH_TEXT, 1));

    const result = await Promise.race([pending, tick(200).then(() => 'timed out')]);
    expect(result).toBe(GRAPH_TEXT);
  });
});

describe('orcaBridge editor document timeout (issue #3 review)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('S8: resolves null after a bounded wait and disposes its listener when no document text ever arrives', async () => {
    vi.useFakeTimers();
    let docHandler: DocHandler | undefined;
    const dispose = vi.fn();
    const orca = {
      plugin: { request: vi.fn().mockResolvedValue(null), on: vi.fn(() => () => {}) },
      document: {
        get: vi.fn().mockResolvedValue(textDoc('', 0)),
        onDidChange: vi.fn((handler: DocHandler) => {
          docHandler = handler;
          return { dispose };
        })
      }
    };

    const bridge = createOrcaBridge(orca as never, 'editor');
    let settled = false;
    let result: string | null | undefined;
    void bridge.getInitialDocument!().then((value) => {
      settled = true;
      result = value;
    });

    await vi.advanceTimersByTimeAsync(0);
    // Orca replays the current, still empty, document and nothing else.
    docHandler?.(textDoc('', 0));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);

    // Bounded: a minute is far beyond any sensible handshake wait.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(settled).toBe(true);
    expect(result).toBeNull();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('App on the editor surface (issue #3)', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(async () => {
    if (root) {
      await act(async () => root!.unmount());
    }
    container?.remove();
    root = null;
    container = null;
  });

  async function fakeEditorBridge(initialDocument: string | null) {
    const dev = createDevBridge('editor');
    const base = await dev.request('graph.summary', {});
    const noWorkspace: GraphSummary = {
      ...base,
      loaded: false,
      workspaceId: 'none',
      workspaceName: 'No workspace',
      error: 'No workspace is open'
    };
    const summaryCalls: Array<Record<string, unknown>> = [];
    const bridge: HostBridge = {
      hostKind: 'orca',
      surface: 'editor',
      capabilities: { lineJump: false, cursorSync: false, workspaceSwitch: true, fileSave: false },
      request: (async (method: string, input: Record<string, unknown>) => {
        if (method === 'graph.summary') {
          summaryCalls.push(input ?? {});
          return typeof input?.rawGraphText === 'string' ? base : noWorkspace;
        }
        if (method === 'workspaces.list') return [];
        return dev.request(method as never, input as never);
      }) as HostBridge['request'],
      onEvent: (_handler: (event: GraphifyHostEvent) => void) => () => {},
      saveExport: async () => ({ saved: false }),
      getInitialDocument: async () => initialDocument
    };
    return { bridge, summaryCalls };
  }

  async function mount(bridge: HostBridge) {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const { App } = await import('../src/App.js');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(<App bridge={bridge} />);
    });
    await act(async () => {
      await tick(20);
    });
  }

  it('S8: loads the opened document via rawGraphText', async () => {
    const { bridge, summaryCalls } = await fakeEditorBridge(GRAPH_TEXT);
    await mount(bridge);
    expect(summaryCalls.length).toBeGreaterThan(0);
    expect(summaryCalls[0]?.rawGraphText).toBe(GRAPH_TEXT);
  });

  it('S8: never falls back to the workspace lookup when the document has not arrived', async () => {
    const { bridge, summaryCalls } = await fakeEditorBridge(null);
    await mount(bridge);
    const workspaceLookups = summaryCalls.filter((input) => typeof input.rawGraphText !== 'string');
    expect(workspaceLookups).toEqual([]);
    expect(container?.textContent ?? '').not.toContain('No workspace is open');
  });
});

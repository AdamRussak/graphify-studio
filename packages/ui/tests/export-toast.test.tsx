// @vitest-environment jsdom
// Issue #8: when an export is not saved for any reason other than the person cancelling
// the dialog, the map (PNG) and DAG (SVG) lenses must toast why. On cancel there is no
// toast at all (neither "Exported" nor "Export failed"), in Orca or VS Code.
//
// saveExport result shape: `{ saved: boolean; cancelled?: boolean; error?: string }`.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExportPayload, GraphSummary, HostBridge, MacroPageResult } from '@graphify-studio/protocol';
import { createDevBridge, createVscodeBridge } from '../src/bridge/index.js';
import { FlowDagLens } from '../src/components/FlowDagLens.js';
import { SigmaMapLens } from '../src/components/SigmaMapLens.js';

vi.mock('sigma', () => ({
  default: class FakeSigma {
    on(): void {}
    kill(): void {}
    refresh(): void {}
    getCanvases(): Record<string, HTMLCanvasElement> {
      return { nodes: document.createElement('canvas') };
    }
    getCamera() {
      return { animate: () => Promise.resolve(), animatedZoom: () => {}, animatedUnzoom: () => {}, animatedReset: () => {} };
    }
    getNodeDisplayData() {
      return undefined;
    }
  }
}));

vi.mock('../src/utils/exportHelpers.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/utils/exportHelpers.js')>();
  return { ...actual, compositeCanvasesToPngBase64: () => 'iVBORw0KGgo=' };
});

vi.mock('@xyflow/react', () => ({
  ReactFlow: () => null,
  Background: () => null,
  Controls: () => null,
  MiniMap: () => null
}));

type SaveExportResult = { saved: boolean; cancelled?: boolean; error?: string };
type SaveExport = (payload: ExportPayload) => Promise<SaveExportResult>;

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

const NOT_AVAILABLE = 'Export is not available in this Orca view';

const PAGE: MacroPageResult = {
  mode: 'full',
  page: 0,
  totalPages: 1,
  nextCursor: null,
  nodes: [{ id: 'a', l: 'a', c: '0', t: 'code', d: 1, x: 0, y: 0 } as MacroPageResult['nodes'][number]],
  edges: [],
  totalNodes: 1,
  totalEdges: 0
};

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let summary: GraphSummary;
let originalGetContext: typeof HTMLCanvasElement.prototype.getContext;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  summary = await createDevBridge('panel').request('graph.summary', {});
  // Let SigmaMapLens's WebGL check pass so it builds the (fake) Sigma renderer.
  originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as never;
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  HTMLCanvasElement.prototype.getContext = originalGetContext;
});

function fakeBridge(saveExport: SaveExport): HostBridge {
  return {
    hostKind: 'orca',
    surface: 'panel',
    capabilities: { lineJump: false, cursorSync: false, workspaceSwitch: true, fileSave: false },
    request: (async (method: string) => {
      if (method === 'graph.macroPage') return PAGE;
      // Keep the DAG lens idle: its subgraph load never settles, so it never toasts.
      return new Promise(() => {});
    }) as HostBridge['request'],
    onEvent: () => () => {},
    saveExport: saveExport as HostBridge['saveExport']
  };
}

async function render(node: JSX.Element): Promise<void> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(node);
  });
  await act(async () => {
    await tick(20);
  });
}

async function runMapExport(saveExport: SaveExport): Promise<{ toasts: string[]; save: ReturnType<typeof vi.fn> }> {
  const toasts: string[] = [];
  const save = vi.fn(saveExport);
  let exportFn: (() => Promise<void>) | null = null;
  await render(
    <SigmaMapLens
      bridge={fakeBridge(save)}
      workspaceId="ws-1"
      summary={summary}
      selectedNodeId={null}
      onSelectNode={() => {}}
      onOpenInDag={() => {}}
      onRegisterExport={(fn) => {
        exportFn = fn;
      }}
      onToast={(msg) => toasts.push(msg)}
    />
  );
  expect(exportFn).toBeTypeOf('function');
  await act(async () => {
    await exportFn!().catch(() => {});
  });
  return { toasts, save };
}

async function runDagExport(saveExport: SaveExport): Promise<{ toasts: string[]; save: ReturnType<typeof vi.fn> }> {
  const toasts: string[] = [];
  const save = vi.fn(saveExport);
  let exportFn: (() => Promise<void>) | null = null;
  await render(
    <FlowDagLens
      bridge={fakeBridge(save)}
      workspaceId="ws-1"
      summary={summary}
      mode="ego"
      onChangeMode={() => {}}
      focusNodeId={summary.gods[0]?.id ?? null}
      onChangeFocusNode={() => {}}
      communityId={null}
      onChangeCommunityId={() => {}}
      pinnedIds={new Set()}
      onTogglePin={() => {}}
      onSelectNode={() => {}}
      onOpenEditor={() => {}}
      onRegisterExport={(fn) => {
        exportFn = fn;
      }}
      onToast={(msg) => toasts.push(msg)}
    />
  );
  expect(exportFn).toBeTypeOf('function');
  await act(async () => {
    await exportFn!().catch(() => {});
  });
  return { toasts, save };
}

const lenses = [
  { name: 'map PNG export (SigmaMapLens)', run: runMapExport },
  { name: 'DAG SVG export (FlowDagLens)', run: runDagExport }
] as const;

describe.each(lenses)('$name toasts (issue #8, E)', ({ run }) => {
  it('still toasts "Exported" when saved', async () => {
    const { toasts, save } = await run(async () => ({ saved: true }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(toasts.some((t) => t.startsWith('Exported'))).toBe(true);
  });

  it('toasts the reason when export is not available here', async () => {
    const { toasts, save } = await run(async () => ({ saved: false, error: NOT_AVAILABLE }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(toasts.some((t) => t.includes(NOT_AVAILABLE))).toBe(true);
    expect(toasts.some((t) => t.startsWith('Exported'))).toBe(false);
  });

  it('toasts the reason when the save fails', async () => {
    const { toasts } = await run(async () => ({ saved: false, error: 'needs a click or key press' }));
    expect(toasts.some((t) => t.includes('needs a click or key press'))).toBe(true);
  });

  it('toasts when saveExport itself rejects', async () => {
    const { toasts } = await run(async () => {
      throw new Error('VS Code saveExport timeout');
    });
    expect(toasts.some((t) => t.includes('VS Code saveExport timeout'))).toBe(true);
  });

  it('shows no toast at all when the person cancels', async () => {
    const { toasts, save } = await run(async () => ({ saved: false, cancelled: true }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(toasts).toEqual([]);
  });

  it('shows no toast at all when the person cancels the VS Code save dialog', async () => {
    // Real VS Code bridge; the host answers a cancelled dialog with { saved: false, cancelled: true }.
    const bridge = createVscodeBridge(
      () => ({
        postMessage: (msg: unknown) => {
          const record = msg as { type?: string; id?: string };
          if (record.type !== 'save-export') return;
          setTimeout(() => {
            window.dispatchEvent(
              new MessageEvent('message', {
                data: { type: 'rpc-result', id: record.id, result: { saved: false, cancelled: true } }
              })
            );
          }, 0);
        }
      }),
      'panel'
    );
    const { toasts, save } = await run((payload) => bridge.saveExport(payload) as Promise<SaveExportResult>);
    expect(save).toHaveBeenCalledTimes(1);
    expect(toasts).toEqual([]);
  });
});

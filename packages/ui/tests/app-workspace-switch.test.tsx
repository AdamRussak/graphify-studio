// @vitest-environment jsdom
// Shortest-path target and relation filter, driven through App by the events a host really sends.
// The lens itself is covered in flow-dag-lens.test.tsx.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  GraphifyHostEvent,
  GraphNavigatePayload,
  GraphSummary,
  HostBridge,
  SubgraphRequest
} from '@graphify-studio/protocol';
import { App } from '../src/App.js';
import { createDevBridge } from '../src/bridge/index.js';

vi.mock('../src/components/SigmaMapLens.js', () => ({ SigmaMapLens: () => null }));
vi.mock('../src/components/RadarLens.js', () => ({ RadarLens: () => null }));
vi.mock('@xyflow/react', () => ({
  ReactFlow: () => null,
  Background: () => null,
  Controls: () => null,
  MiniMap: () => null,
  Handle: () => null,
  Position: { Left: 'left', Right: 'right', Top: 'top', Bottom: 'bottom' },
  MarkerType: { Arrow: 'arrow', ArrowClosed: 'arrowclosed' }
}));
vi.mock('elkjs/lib/elk.bundled.js', () => ({
  default: class {
    layout = async () => ({ id: 'root', children: [] });
  }
}));

describe('App shortest-path target and relation filter', () => {
  let root: Root;
  let container: HTMLDivElement;
  let emit: (event: GraphifyHostEvent) => void;
  let requests: SubgraphRequest[];
  let summaryRequests: number;

  // Workspace "a" has gods a-0, a-1, a-2; workspace "b" has b-0, b-1, b-2. The default target is <ws>-1.
  beforeEach(async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    requests = [];
    summaryRequests = 0;
    const dev = createDevBridge('panel');
    const base = await dev.request('graph.summary', {});
    const summaryOf = (workspaceId: string): GraphSummary => ({
      ...base,
      workspaceId,
      workspaceName: workspaceId,
      communities: [],
      stats: { ...base.stats, relations: { calls: 3, uses: 1 } },
      gods: [0, 1, 2].map((n) => ({
        id: `${workspaceId}-${n}`,
        label: `${workspaceId}-${n}`,
        degree: 1,
        community: '0'
      }))
    });
    const bridge: HostBridge = {
      ...dev,
      request: (async (method: string, input: { workspaceId?: string }) => {
        if (method === 'workspaces.list') {
          return ['a', 'b'].map((id) => ({ id, name: id, path: `/${id}`, branch: 'main', hasGraph: true }));
        }
        if (method === 'graph.summary') {
          summaryRequests += 1;
          return summaryOf(input.workspaceId ?? 'a');
        }
        if (method === 'graph.subgraph') {
          requests.push(input as SubgraphRequest);
          return { mode: 'path', nodes: [], edges: [], truncated: false, totalMatched: 0 };
        }
        return dev.request(method as never, input as never);
      }) as HostBridge['request'],
      onEvent: (handler) => {
        emit = handler;
        return () => {};
      }
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<App bridge={bridge} />));
    await navigate({ lens: 'dag', dagMode: 'path', targetNodeId: 'a-2' });
    expect(lastPath(), 'precondition: the navigated target is requested').toEqual({ workspaceId: 'a', target: 'a-2' });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  async function send(event: GraphifyHostEvent) {
    await act(async () => emit(event));
  }

  const navigate = (payload: GraphNavigatePayload) => send({ type: 'graph.navigate', payload });

  function lastPath() {
    const last = requests.at(-1);
    return { workspaceId: last?.workspaceId, target: last?.targetNodeId };
  }

  it('drops the old target when graph.navigate switches workspace without a target', async () => {
    await navigate({ workspaceId: 'b' });
    expect(lastPath(), 'workspace b was asked for a path to a node of workspace a').toEqual({
      workspaceId: 'b',
      target: 'b-1'
    });
  });

  it('uses the new target when graph.navigate switches workspace with one', async () => {
    await navigate({ workspaceId: 'b', targetNodeId: 'b-2' });
    expect(lastPath(), 'the target named by graph.navigate was lost').toEqual({ workspaceId: 'b', target: 'b-2' });
  });

  it('keeps the target when graph.navigate stays in the workspace and names no target', async () => {
    await navigate({ workspaceId: 'a', nodeId: 'a-0' });
    expect(lastPath()).toEqual({ workspaceId: 'a', target: 'a-2' });
  });

  it('keeps the relation filter when graph.updated reloads the same workspace', async () => {
    const chip = () =>
      [...container.querySelectorAll<HTMLButtonElement>('[aria-label="Relation filters"] button')].find(
        (button) => button.textContent === 'calls'
      );
    await act(async () => chip()!.click());
    expect(requests.at(-1)?.relations, 'precondition: the filter is active').toEqual(['calls']);
    const before = summaryRequests;
    // The Orca worker sends this event without a summary.
    await send({ type: 'graph.updated', workspaceId: 'a' } as GraphifyHostEvent);
    expect(summaryRequests, 'precondition: the event reloads the summary').toBe(before + 1);
    expect(
      { pressed: chip()?.getAttribute('aria-pressed'), relations: requests.at(-1)?.relations },
      'a reload dropped the relation filter'
    ).toEqual({ pressed: 'true', relations: ['calls'] });
  });
});

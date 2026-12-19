// @vitest-environment jsdom
// A `graph.navigate` request (or the MCP graphify_show_path tool) sets the shortest-path target
// through `externalTargetNodeId`. A summary refresh or a filter change must not replace that target
// with the default one, `summary.gods[1]`.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GodNodeInfo, GraphSummary, HostBridge, SubgraphRequest } from '@graphify-studio/protocol';
import { createDevBridge } from '../src/bridge/index.js';
import { FlowDagLens } from '../src/components/FlowDagLens.js';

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

const god = (id: string): GodNodeInfo => ({ id, label: id, degree: 1, community: '0' });
const DEFAULT_TARGET = 'god-1';
const EXTERNAL_TARGET = 'god-2';
const GODS = [god('god-0'), god(DEFAULT_TARGET), god(EXTERNAL_TARGET)];

type LensProps = Parameters<typeof FlowDagLens>[0];

describe('FlowDagLens shortest-path target', () => {
  let root: Root;
  let container: HTMLDivElement;
  let requests: SubgraphRequest[];
  let baseSummary: GraphSummary;
  let baseProps: Omit<LensProps, 'summary'>;

  beforeEach(async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    requests = [];
    const dev = createDevBridge('panel');
    baseSummary = { ...(await dev.request('graph.summary', {})), communities: [], gods: GODS };
    baseSummary.stats = { ...baseSummary.stats, relations: { calls: 3, uses: 1 } };
    const bridge: HostBridge = {
      ...dev,
      request: (async (method: string, input: unknown) => {
        if (method !== 'graph.subgraph') return dev.request(method as never, input as never);
        requests.push(input as SubgraphRequest);
        return { mode: 'path', nodes: [], edges: [], truncated: false, totalMatched: 0 };
      }) as HostBridge['request']
    };
    // One set of callbacks for all renders: they are effect dependencies of the lens.
    baseProps = {
      bridge,
      workspaceId: 'ws',
      mode: 'path',
      onChangeMode: () => {},
      focusNodeId: 'god-0',
      onChangeFocusNode: () => {},
      externalTargetNodeId: EXTERNAL_TARGET,
      communityId: null,
      onChangeCommunityId: () => {},
      pinnedIds: new Set(),
      onTogglePin: () => {},
      onSelectNode: () => {},
      onOpenEditor: () => {},
      onRegisterExport: () => {},
      onToast: () => {}
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  async function render(gods: GodNodeInfo[], props: Partial<LensProps> = {}) {
    await act(async () => {
      root.render(<FlowDagLens {...baseProps} {...props} summary={{ ...baseSummary, gods }} />);
    });
  }

  /** What the user sees selected, and what the last path request asked the host for. */
  function target() {
    const select = container.querySelector<HTMLSelectElement>('select[aria-label="Shortest path target symbol"]');
    return { selected: select?.value, requested: requests.at(-1)?.targetNodeId };
  }

  const both = (id: string) => ({ selected: id, requested: id });

  it('uses externalTargetNodeId on the first render', async () => {
    await render(GODS);
    expect(target()).toEqual(both(EXTERNAL_TARGET));
  });

  it('keeps externalTargetNodeId when the summary is replaced by one with equal gods', async () => {
    await render(GODS);
    await render([...GODS]);
    expect(target(), 'a new gods array reset the target to gods[1]').toEqual(both(EXTERNAL_TARGET));
  });

  it('keeps externalTargetNodeId when the refreshed summary has different gods', async () => {
    await render(GODS);
    await render([god('god-9'), god('god-8'), god(EXTERNAL_TARGET)]);
    expect(target(), 'refreshed gods reset the target to gods[1]').toEqual(both(EXTERNAL_TARGET));
  });

  it('keeps externalTargetNodeId when the language and folder filters change', async () => {
    await render(GODS);
    // The app reloads the summary for the new filter, so both props change together.
    await render([god('god-0'), god(DEFAULT_TARGET), god(EXTERNAL_TARGET)], { language: 'ts', folder: 'src' });
    expect(requests.at(-1)).toMatchObject({ language: 'ts', folder: 'src' });
    expect(target(), 'a filter change reset the target to gods[1]').toEqual(both(EXTERNAL_TARGET));
  });

  it('still resets to gods[1] on a workspace switch when there is no external target', async () => {
    await render(GODS, { externalTargetNodeId: null });
    expect(target()).toEqual(both(DEFAULT_TARGET));
    await render([god('other-0'), god('other-1')], { workspaceId: 'other', externalTargetNodeId: null });
    expect(target()).toEqual(both('other-1'));
  });

  async function pickTarget(id: string) {
    await act(async () => {
      const select = container.querySelector<HTMLSelectElement>('select[aria-label="Shortest path target symbol"]')!;
      select.value = id;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(target(), 'precondition: the dropdown choice is applied').toEqual(both(id));
  }

  it('keeps a target picked in the dropdown when the summary is refreshed', async () => {
    await render(GODS, { externalTargetNodeId: null });
    await pickTarget('god-0');
    await render([...GODS], { externalTargetNodeId: null });
    expect(target(), 'a refresh replaced the picked target').toEqual(both('god-0'));
  });

  it('keeps a target picked over an external one when the summary is refreshed', async () => {
    await render(GODS);
    await pickTarget('god-0');
    await render([...GODS]);
    expect(target(), 'a refresh replaced the picked target').toEqual(both('god-0'));
  });

  it('replaces a picked target when a new external target arrives', async () => {
    await render(GODS, { externalTargetNodeId: null });
    await pickTarget('god-0');
    await render(GODS, { externalTargetNodeId: EXTERNAL_TARGET });
    expect(target()).toEqual(both(EXTERNAL_TARGET));
  });

  it('drops a picked target on a workspace switch', async () => {
    await render(GODS, { externalTargetNodeId: null });
    await pickTarget('god-0');
    await render([god('other-0'), god('other-1')], { workspaceId: 'other', externalTargetNodeId: null });
    expect(target()).toEqual(both('other-1'));
  });

  it('falls back to gods[1] when a refresh brings the first gods', async () => {
    await render([], { externalTargetNodeId: null });
    await render(GODS, { externalTargetNodeId: null });
    expect(target()).toEqual(both(DEFAULT_TARGET));
  });

  function chip(relation: string) {
    const chips = container.querySelectorAll<HTMLButtonElement>('[aria-label="Relation filters"] button');
    return [...chips].find((button) => button.textContent === relation);
  }

  async function pressChip(relation: string) {
    await act(async () => chip(relation)!.click());
    expect(chip(relation)?.getAttribute('aria-pressed'), 'precondition: the chip is pressed').toBe('true');
    expect(requests.at(-1)?.relations).toContain(relation);
  }

  const filterState = (relation: string) => ({
    pressed: chip(relation)?.getAttribute('aria-pressed'),
    relations: requests.at(-1)?.relations
  });

  it('keeps the relation filter when the summary is refreshed', async () => {
    await render(GODS);
    await pressChip('calls');
    await render([...GODS]);
    expect(filterState('calls'), 'a refresh dropped the relation filter').toEqual({
      pressed: 'true',
      relations: ['calls']
    });
  });

  it('clears the relation filter on a workspace switch', async () => {
    await render(GODS);
    await pressChip('calls');
    await render([god('other-0'), god('other-1')], { workspaceId: 'other' });
    expect(filterState('calls')).toEqual({ pressed: 'false', relations: undefined });
  });

  it('does not keep filtering by a relation whose chip a refresh removed', async () => {
    await render(GODS);
    await pressChip('calls');
    await pressChip('uses');
    baseSummary = { ...baseSummary, stats: { ...baseSummary.stats, relations: { calls: 3 } } };
    await render([...GODS]);
    expect(chip('uses')).toBeUndefined();
    expect(filterState('calls'), 'only the relation that still has a chip may filter').toEqual({
      pressed: 'true',
      relations: ['calls']
    });
  });
});

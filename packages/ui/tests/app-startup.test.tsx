// @vitest-environment jsdom
// Which workspace the panel opens on startup. workspaces.list cannot say that the focused workspace is
// missing from it (a WSL or SSH one), so the panel must not guess from the list.
//
// Contract: on the panel surface, the startup graph.summary carries no workspaceId. The host resolves
// the focused workspace, and the panel adopts the workspaceId of the answer. The editor surface still
// sends the listed id with its document, because later requests such as editor.open need it.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GraphSummary, HostBridge } from '@graphify-studio/protocol';
import { App } from '../src/App.js';
import { createDevBridge } from '../src/bridge/index.js';

vi.mock('../src/components/SigmaMapLens.js', () => ({ SigmaMapLens: () => null }));
vi.mock('../src/components/FlowDagLens.js', () => ({ FlowDagLens: () => null }));
vi.mock('../src/components/RadarLens.js', () => ({ RadarLens: () => null }));

const RUNTIME_MESSAGE =
  'The focused workspace is open in a remote runtime (WSL or SSH) that this worker cannot reach.';

interface HostRequest {
  method: string;
  workspaceId?: string;
  rawGraphText?: string;
}

describe('App startup workspace', () => {
  let root: Root;
  let container: HTMLDivElement;
  let requests: HostRequest[];

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    requests = [];
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  /** Starts App on a host that answers like the Orca worker: no id means the focused workspace. */
  async function start(options: { listed: string[]; focused: string; focusedName?: string; document?: string }) {
    const dev = createDevBridge(options.document ? 'editor' : 'panel');
    const base = await dev.request('graph.summary', {});
    const summaryOf = (id = options.focused): GraphSummary => {
      const workspaceName = id === options.focused ? options.focusedName ?? id : id;
      return options.listed.includes(id)
        ? { ...base, workspaceId: id, workspaceName }
        : { ...base, workspaceId: id, workspaceName, loaded: false, error: RUNTIME_MESSAGE };
    };
    const bridge: HostBridge = {
      ...dev,
      capabilities: { ...dev.capabilities, workspaceSwitch: true },
      request: (async (method: string, input: Omit<HostRequest, 'method'>) => {
        requests.push({ ...input, method });
        if (method === 'workspaces.list') {
          return options.listed.map((id) => ({ id, name: id, path: `/${id}`, branch: 'main', hasGraph: true }));
        }
        if (method === 'graph.summary' || method === 'graph.reload') return summaryOf(input.workspaceId);
        if (method === 'graph.sync') {
          const summary = summaryOf(input.workspaceId);
          return { ok: summary.loaded, mode: 'update', durationMs: 1, command: 'graphify update .', error: summary.error };
        }
        return dev.request(method as never, input as never);
      }) as HostBridge['request'],
      onEvent: () => () => {},
      getInitialDocument: async () => options.document ?? null
    };
    await act(async () => root.render(<App bridge={bridge} />));
  }

  const idsSentTo = (method: string) =>
    requests.filter((request) => request.method === method).map((request) => request.workspaceId);

  async function press(label: string) {
    const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    await act(async () => button!.click());
  }

  it('sends the startup graph.summary without a workspaceId and shows the runtime message when the focused workspace is unlisted', async () => {
    await start({ listed: ['local-ws'], focused: 'wsl-ws' });
    expect(idsSentTo('graph.summary'), 'startup must leave the choice of workspace to the host').toEqual([undefined]);
    expect(container.textContent).toContain(RUNTIME_MESSAGE);
  });

  it('never sends the listed workspace to Sync or Refresh when the focused workspace is unlisted', async () => {
    await start({ listed: ['local-ws'], focused: 'wsl-ws' });
    await press('Sync graphify');
    await press('Refresh graph');
    expect(
      { sync: idsSentTo('graph.sync'), reload: idsSentTo('graph.reload') },
      'the panel must act on the workspace the host answered with, not on the listed one'
    ).toEqual({ sync: ['wsl-ws'], reload: ['wsl-ws'] });
  });

  it('still selects the focused workspace on startup when it is listed', async () => {
    await start({ listed: ['focused-ws', 'other-ws'], focused: 'focused-ws' });
    const select = container.querySelector<HTMLSelectElement>('select[aria-label="Workspace"]');
    expect(select?.value).toBe('focused-ws');
    expect(container.textContent).not.toContain(RUNTIME_MESSAGE);
    await press('Sync graphify');
    expect(idsSentTo('graph.sync')).toEqual(['focused-ws']);
  });

  it('still sends the listed workspaceId with the document on the editor surface', async () => {
    const text = JSON.stringify({ nodes: [], links: [] });
    await start({ listed: ['focused-ws'], focused: 'focused-ws', document: text });
    expect(requests.filter((request) => request.method === 'graph.summary')).toMatchObject([
      { workspaceId: 'focused-ws', rawGraphText: text }
    ]);
  });

  // Workspace selector. When the active workspace is not in workspaces.list, a <select> silently shows
  // its first option instead, and picking that option fires no change event.
  // Contract: an unlisted active workspace gets its own option, labelled with summary.workspaceName.

  const selector = () => container.querySelector<HTMLSelectElement>('select[aria-label="Workspace"]')!;

  it('shows the unlisted active workspace as the selected option, labelled with the name the host answered with', async () => {
    await start({ listed: ['local-ws'], focused: 'wsl-ws', focusedName: 'WSL repo' });
    expect(
      { value: selector().value, label: selector().selectedOptions[0]?.textContent },
      'the selector must show the active workspace, not the first listed one'
    ).toEqual({ value: 'wsl-ws', label: 'WSL repo' });
    expect([...selector().options].map((option) => option.value).sort()).toEqual(['local-ws', 'wsl-ws']);
  });

  it('can switch from the unlisted active workspace to a listed one', async () => {
    await start({ listed: ['local-ws'], focused: 'wsl-ws', focusedName: 'WSL repo' });
    expect(selector().value, 'a user cannot pick "local-ws" while it already looks selected').not.toBe('local-ws');
    await act(async () => {
      selector().value = 'local-ws';
      selector().dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(idsSentTo('graph.summary').at(-1), 'switching must name the picked workspace').toBe('local-ws');
    expect(selector().value).toBe('local-ws');
    expect(container.textContent).not.toContain(RUNTIME_MESSAGE);
  });

  it('adds no extra option when the active workspace is listed', async () => {
    await start({ listed: ['focused-ws', 'other-ws'], focused: 'focused-ws', focusedName: 'Focused repo' });
    expect(selector().value).toBe('focused-ws');
    expect([...selector().options].map((option) => option.value)).toEqual(['focused-ws', 'other-ws']);
  });
});

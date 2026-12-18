// @vitest-environment jsdom
// Issue #8: the VS Code bridge must pass a cancelled save dialog through as
// { saved: false, cancelled: true }, so the lenses stay silent instead of toasting "Export failed".
import { describe, expect, it } from 'vitest';
import { createVscodeBridge } from '../src/bridge/index.js';

// obtainVsCodeApi caches the first acquired API per page, so every bridge here shares one stub.
let nextResult: unknown;
const acquire = () => ({
  postMessage: (msg: unknown) => {
    const record = msg as { type?: string; id?: string };
    if (record.type !== 'save-export') return;
    window.dispatchEvent(
      new MessageEvent('message', { data: { type: 'rpc-result', id: record.id, result: nextResult } })
    );
  }
});

function bridgeAnswering(result: unknown) {
  nextResult = result;
  return createVscodeBridge(acquire, 'panel');
}

const PAYLOAD = { filename: 'dag.svg', mimeType: 'image/svg+xml', content: '<svg />', encoding: 'utf8' } as const;

describe('vscodeBridge.saveExport result mapping (issue #8)', () => {
  it('reports a cancelled save dialog as { saved: false, cancelled: true }', async () => {
    const res = await bridgeAnswering({ saved: false, cancelled: true }).saveExport(PAYLOAD);
    expect(res).toEqual({ saved: false, cancelled: true });
  });

  it('still reports a real save as saved', async () => {
    const res = await bridgeAnswering({ saved: true }).saveExport(PAYLOAD);
    expect(res.saved).toBe(true);
    expect((res as { cancelled?: boolean }).cancelled).not.toBe(true);
  });
});

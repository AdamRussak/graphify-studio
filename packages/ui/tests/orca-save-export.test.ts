// @vitest-environment jsdom
// Issue #8: "Export PNG does nothing in Orca". Orca's `orca.files.saveAs` takes
// `{ suggestedName?, mimeType?, data: string | ArrayBuffer }` and resolves `{ status: 'saved' | 'cancelled' }`.
// It exists only in desktop isolated frames, so the bridge must say why when it is missing.
//
// Result shape the bridge must return: `{ saved: boolean; cancelled?: boolean; error?: string }`.
import { describe, expect, it, vi } from 'vitest';
import type { ExportPayload } from '@graphify-studio/protocol';
import { createOrcaBridge } from '../src/bridge/index.js';

interface SaveExportResult {
  saved: boolean;
  cancelled?: boolean;
  error?: string;
}

// The 8-byte PNG signature.
const PNG_BASE64 = 'iVBORw0KGgo=';
const PNG_BYTES = [137, 80, 78, 71, 13, 10, 26, 10];

const PNG_PAYLOAD: ExportPayload = {
  filename: 'graphify-map-ws-1.png',
  mimeType: 'image/png',
  content: PNG_BASE64,
  encoding: 'base64'
};

const SVG_PAYLOAD: ExportPayload = {
  filename: 'graphify-ego-ws-1.svg',
  mimeType: 'image/svg+xml',
  content: '<svg xmlns="http://www.w3.org/2000/svg" />',
  encoding: 'utf8'
};

function orcaWith(files: unknown) {
  return {
    plugin: { request: vi.fn().mockResolvedValue(null), on: vi.fn(() => () => {}) },
    files
  };
}

function bytesOf(data: unknown): number[] {
  const tag = Object.prototype.toString.call(data);
  if (tag === '[object ArrayBuffer]') return Array.from(new Uint8Array(data as ArrayBuffer));
  if (ArrayBuffer.isView(data)) {
    return Array.from(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  }
  throw new Error(`expected ArrayBuffer or Uint8Array, got ${tag}: ${String(data)}`);
}

async function saveWith(files: unknown, payload: ExportPayload = PNG_PAYLOAD): Promise<SaveExportResult> {
  const bridge = createOrcaBridge(orcaWith(files) as never, 'panel');
  return (await bridge.saveExport(payload)) as SaveExportResult;
}

describe('orcaBridge.saveExport argument shape (issue #8, A)', () => {
  it('passes a base64 PNG to saveAs as decoded bytes in `data`, without content/encoding', async () => {
    const saveAs = vi.fn().mockResolvedValue({ status: 'saved' });
    await saveWith({ saveAs }, PNG_PAYLOAD);

    expect(saveAs).toHaveBeenCalledTimes(1);
    const options = saveAs.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(options.suggestedName).toBe('graphify-map-ws-1.png');
    expect(options.mimeType).toBe('image/png');
    expect('content' in options).toBe(false);
    expect('encoding' in options).toBe(false);
    expect(bytesOf(options.data)).toEqual(PNG_BYTES);
  });

  it('passes utf8 SVG text to saveAs as a string in `data`', async () => {
    const saveAs = vi.fn().mockResolvedValue({ status: 'saved' });
    await saveWith({ saveAs }, SVG_PAYLOAD);

    const options = saveAs.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(options).toEqual({
      suggestedName: 'graphify-ego-ws-1.svg',
      mimeType: 'image/svg+xml',
      data: '<svg xmlns="http://www.w3.org/2000/svg" />'
    });
  });
});

describe('orcaBridge.saveExport result mapping (issue #8, B)', () => {
  it("maps { status: 'saved' } to saved true", async () => {
    const res = await saveWith({ saveAs: vi.fn().mockResolvedValue({ status: 'saved' }) });
    expect(res.saved).toBe(true);
    expect(res.cancelled).not.toBe(true);
    expect(res.error).toBeUndefined();
  });

  it("maps { status: 'cancelled' } to saved false, cancelled true, and no error", async () => {
    const res = await saveWith({ saveAs: vi.fn().mockResolvedValue({ status: 'cancelled' }) });
    expect(res.saved).toBe(false);
    expect(res.cancelled).toBe(true);
    expect(res.error).toBeUndefined();
  });
});

describe('orcaBridge.saveExport failures (issue #8, C and D)', () => {
  it('does not throw when saveAs rejects; returns saved false with an error reason', async () => {
    const saveAs = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('needs a click or key press'), { code: 'no_user_activation' }));
    const res = await saveWith({ saveAs });
    expect(res.saved).toBe(false);
    expect(res.cancelled).not.toBe(true);
    expect(typeof res.error).toBe('string');
    expect(res.error).toContain('needs a click or key press');
  });

  it('returns a "not available" reason when orca.files is missing', async () => {
    const res = await saveWith(undefined);
    expect(res.saved).toBe(false);
    expect(res.cancelled).not.toBe(true);
    expect(res.error).toMatch(/not available/i);
  });

  it('returns a "not available" reason when orca.files.saveAs is missing', async () => {
    const res = await saveWith({});
    expect(res.saved).toBe(false);
    expect(res.error).toMatch(/not available/i);
  });
});

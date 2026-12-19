import type {
  ExportPayload,
  GraphifyHostEvent,
  GraphifyRpcMap,
  GraphifyRpcMethod,
  GraphNavigatePayload,
  HostBridge,
  SaveExportResult
} from '@graphify-studio/protocol';

export interface OrcaPluginApi {
  request<K extends GraphifyRpcMethod>(
    method: K,
    input: GraphifyRpcMap[K]['input'],
    options?: { timeoutMs?: number }
  ): Promise<GraphifyRpcMap[K]['output']>;
  on?(event: string, handler: (payload: unknown) => void): (() => void) | void;
}

type OrcaDocumentValue = string | { content?: string | { kind?: string; text?: string }; text?: string } | null;

export interface OrcaDocumentApi {
  get(): Promise<OrcaDocumentValue>;
  onDidChange?(
    handler: (doc: OrcaDocumentValue) => void
  ): (() => void) | { dispose?: () => void } | void;
}

export interface OrcaFilesApi {
  saveAs(options: {
    suggestedName?: string;
    mimeType?: string;
    data: string | ArrayBuffer | ArrayBufferView;
  }): Promise<{ status: 'saved' | 'cancelled' }>;
}

export interface OrcaGlobal {
  plugin: OrcaPluginApi;
  on?(event: string, handler: (payload: unknown) => void): (() => void) | void;
  files?: OrcaFilesApi;
  document?: OrcaDocumentApi;
}

function extractDocumentText(doc: OrcaDocumentValue | undefined): string | null {
  if (typeof doc === 'string') return doc;
  if (doc && typeof doc === 'object') {
    if (typeof doc.content === 'string') return doc.content;
    if (doc.content && typeof doc.content === 'object' && typeof doc.content.text === 'string') {
      return doc.content.text;
    }
    if (typeof doc.text === 'string') return doc.text;
  }
  return null;
}

function nonEmptyDocumentText(doc: OrcaDocumentValue | undefined): string | null {
  const text = extractDocumentText(doc);
  return text && text.length > 0 ? text : null;
}

function normalizeThemeMode(payload: unknown): 'dark' | 'light' | null {
  if (payload === 'dark' || payload === 'light') return payload;
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (record.mode === 'dark' || record.mode === 'light') return record.mode;
    if (record.theme === 'dark' || record.theme === 'light') return record.theme;
    if (record.colorScheme === 'dark' || record.colorScheme === 'light') return record.colorScheme;
  }
  return null;
}

function stripUndefined<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value)) {
    if (val !== undefined) {
      clean[key] = stripUndefined(val);
    }
  }
  return clean as T;
}

const DOCUMENT_HANDSHAKE_MS = 2_000;
const EXPORT_NOT_AVAILABLE = 'Export is not available here';

function exportBytes(payload: ExportPayload): string | Uint8Array {
  if (payload.encoding !== 'base64') return payload.content;
  const binary = atob(payload.content);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function exportFailure(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  const text = String(err);
  return text && text !== 'undefined' ? text : 'Export failed';
}

function releaseDocumentSubscription(
  subscription: (() => void) | { dispose?: () => void } | void
): () => void {
  if (typeof subscription === 'function') return subscription;
  if (subscription && typeof subscription.dispose === 'function') {
    const dispose = subscription.dispose;
    return () => {
      dispose();
    };
  }
  return () => {};
}

export function createOrcaBridge(
  orca: OrcaGlobal,
  surface: 'panel' | 'editor'
): HostBridge {
  let cachedDocPromise: Promise<string | null> | null = null;
  let publishDocumentText: (text: string) => void = () => {};

  const readDocumentOnce = (): Promise<string | null> => {
    if (!orca.document) return Promise.resolve(null);
    if (cachedDocPromise) return cachedDocPromise;

    let resolveReady: (value: string | null) => void = () => {};
    let settled = false;
    let released = false;
    let release = (): void => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    cachedDocPromise = new Promise<string | null>((resolve) => {
      resolveReady = resolve;
    });

    const releaseOnce = (): void => {
      if (released) return;
      released = true;
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      release();
    };

    const finish = (text: string | null): void => {
      if (settled) {
        if (text) cachedDocPromise = Promise.resolve(text);
        return;
      }
      settled = true;
      releaseOnce();
      resolveReady(text);
    };
    publishDocumentText = (text: string) => {
      finish(text);
    };

    // Arm the deadline before subscribing so a synchronous replay still clears it.
    timer = setTimeout(() => finish(null), DOCUMENT_HANDSHAKE_MS);

    let listening = false;
    let replayedText: string | null = null;
    if (orca.document.onDidChange) {
      const subscription = orca.document.onDidChange((doc) => {
        const text = nonEmptyDocumentText(doc);
        if (!text) return;
        if (!listening) {
          replayedText = text;
          return;
        }
        finish(text);
      });
      release = releaseDocumentSubscription(subscription);
      listening = true;
      if (replayedText) finish(replayedText);
    }

    void orca.document
      .get()
      .then((res) => {
        const text = nonEmptyDocumentText(res);
        if (text) finish(text);
        else if (!orca.document?.onDidChange) finish(null);
      })
      .catch(() => {
        if (!orca.document?.onDidChange) finish(null);
      });

    return cachedDocPromise;
  };

  // Trigger Orca custom editor document handshake immediately on startup
  if (surface === 'editor' && orca.document) {
    void readDocumentOnce();
  }

  return {
    hostKind: 'orca',
    surface,
    capabilities: {
      lineJump: false,
      cursorSync: false,
      workspaceSwitch: true,
      fileSave: Boolean(orca.files?.saveAs),
      chatSend: true,
      agentLaunch: true
    },
    request<K extends GraphifyRpcMethod>(
      method: K,
      input: GraphifyRpcMap[K]['input']
    ): Promise<GraphifyRpcMap[K]['output']> {
      const options = method === 'graph.sync' ? { timeoutMs: 120_000 } : undefined;
      return orca.plugin.request(method, stripUndefined(input), options);
    },
    onEvent(handler: (event: GraphifyHostEvent) => void): () => void {
      const cleanups: Array<() => void> = [];

      const subscribePlugin = (eventName: GraphifyHostEvent['type']) => {
        if (!orca.plugin.on) return;
        const unsub = orca.plugin.on(eventName, (payload) => {
          if (payload && typeof payload === 'object') {
            if (eventName === 'graph.navigate' && !('type' in payload)) {
              handler({ type: 'graph.navigate', payload: payload as GraphNavigatePayload });
              return;
            }
            handler(payload as GraphifyHostEvent);
          }
        });
        if (typeof unsub === 'function') cleanups.push(unsub);
      };

      subscribePlugin('graph.updated');
      subscribePlugin('cursor.focus');
      subscribePlugin('graph.navigate');
      subscribePlugin('theme.changed');

      if (orca.on) {
        const unsubTheme = orca.on('theme', (payload) => {
          const mode = normalizeThemeMode(payload);
          if (mode) {
            handler({ type: 'theme.changed', mode });
          }
        });
        if (typeof unsubTheme === 'function') cleanups.push(unsubTheme);
      }

      if (surface === 'editor' && orca.document?.onDidChange) {
        const unsubDoc = orca.document.onDidChange((doc) => {
          const rawGraphText = nonEmptyDocumentText(doc);
          if (!rawGraphText) return;
          publishDocumentText(rawGraphText);
          void orca.plugin
            .request('graph.summary', { rawGraphText })
            .then((summary) => {
              handler({
                type: 'graph.updated',
                workspaceId: summary.workspaceId,
                summary
              });
            })
            .catch(() => {
              // Host summary failure will be surfaced on next explicit load
            });
        });
        if (typeof unsubDoc === 'function') cleanups.push(unsubDoc);
        else if (unsubDoc && typeof unsubDoc.dispose === 'function') {
          cleanups.push(() => unsubDoc.dispose?.());
        }
      }

      return () => {
        for (const fn of cleanups) fn();
      };
    },
    async saveExport(payload: ExportPayload): Promise<SaveExportResult> {
      const saveAs = orca.files?.saveAs;
      if (typeof saveAs !== 'function') {
        return { saved: false, error: EXPORT_NOT_AVAILABLE };
      }
      try {
        const res = await saveAs({
          suggestedName: payload.filename,
          mimeType: payload.mimeType,
          data: exportBytes(payload)
        });
        if (res.status === 'cancelled') return { saved: false, cancelled: true };
        if (res.status === 'saved') return { saved: true };
        return { saved: false, error: 'Export failed' };
      } catch (err) {
        return { saved: false, error: exportFailure(err) };
      }
    },
    getInitialDocument(): Promise<string | null> {
      return readDocumentOnce();
    }
  };
}

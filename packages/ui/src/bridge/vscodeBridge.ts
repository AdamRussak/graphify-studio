import type {
  ExportPayload,
  GraphifyHostEvent,
  SaveExportResult,
  GraphifyRpcMap,
  GraphifyRpcMethod,
  GraphNavigatePayload,
  HostBridge
} from '@graphify-studio/protocol';

export interface VsCodeWebviewApi {
  postMessage(message: unknown): void;
  getState?(): unknown;
  setState?(state: unknown): void;
}

interface PendingRpc {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let cachedVsCodeApi: VsCodeWebviewApi | null = null;

function obtainVsCodeApi(acquire: () => VsCodeWebviewApi): VsCodeWebviewApi {
  if (!cachedVsCodeApi) {
    cachedVsCodeApi = acquire();
  }
  return cachedVsCodeApi;
}

export function createVscodeBridge(
  acquire: () => VsCodeWebviewApi,
  surface: 'panel' | 'editor'
): HostBridge {
  const vscode = obtainVsCodeApi(acquire);
  const pending = new Map<string, PendingRpc>();
  const listeners = new Set<(event: GraphifyHostEvent) => void>();
  let seq = 0;
  let initialDocText: string | null = null;

  const onMessage = (ev: MessageEvent<unknown>): void => {
    const data = ev.data;
    if (!data || typeof data !== 'object') return;
    const msg = data as Record<string, unknown>;

    if (msg.type === 'rpc-result' && typeof msg.id === 'string') {
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) {
        entry.reject(new Error(typeof msg.error === 'string' ? msg.error : 'RPC failed'));
      } else {
        entry.resolve(msg.result);
      }
      return;
    }

    if (msg.type === 'rpc-error' && typeof msg.id === 'string') {
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      entry.reject(new Error(typeof msg.message === 'string' ? msg.message : 'RPC failed'));
      return;
    }

    if (msg.type === 'event' && msg.event && typeof msg.event === 'object') {
      const hostEvent = msg.event as GraphifyHostEvent;
      for (const listener of listeners) {
        listener(hostEvent);
      }
      return;
    }

    if (
      msg.type === 'graph.updated' ||
      msg.type === 'cursor.focus' ||
      msg.type === 'graph.navigate' ||
      msg.type === 'theme.changed'
    ) {
      const hostEvent =
        msg.type === 'graph.navigate' && !('payload' in msg)
          ? ({ type: 'graph.navigate', payload: msg as unknown as GraphNavigatePayload } as GraphifyHostEvent)
          : (msg as unknown as GraphifyHostEvent);
      for (const listener of listeners) {
        listener(hostEvent);
      }
      return;
    }

    if (msg.type === 'document' && typeof msg.text === 'string') {
      initialDocText = msg.text;
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('message', onMessage);
  }

  return {
    hostKind: 'vscode',
    surface,
    capabilities: {
      lineJump: true,
      cursorSync: true,
      workspaceSwitch: true,
      fileSave: true,
      chatSend: true,
      agentLaunch: true
    },
    request<K extends GraphifyRpcMethod>(
      method: K,
      input: GraphifyRpcMap[K]['input']
    ): Promise<GraphifyRpcMap[K]['output']> {
      const id = `rpc_${++seq}_${Date.now()}`;
      const timeoutMs = method === 'graph.sync' ? 120_000 : 15_000;
      return new Promise<GraphifyRpcMap[K]['output']>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`VS Code RPC timeout for ${method}`));
        }, timeoutMs);

        pending.set(id, {
          resolve: (val) => resolve(val as GraphifyRpcMap[K]['output']),
          reject,
          timer
        });
        vscode.postMessage({ type: 'rpc', id, method, input });
      });
    },
    onEvent(handler: (event: GraphifyHostEvent) => void): () => void {
      listeners.add(handler);
      return () => {
        listeners.delete(handler);
      };
    },
    async saveExport(payload: ExportPayload): Promise<SaveExportResult> {
      const id = `export_${++seq}_${Date.now()}`;
      return new Promise<SaveExportResult>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error('VS Code saveExport timeout'));
        }, 30_000);

        pending.set(id, {
          resolve: (val) => {
            const res =
              val && typeof val === 'object'
                ? (val as { saved?: boolean; cancelled?: boolean; error?: unknown })
                : {};
            const result: SaveExportResult = { saved: Boolean(res.saved) };
            if (res.cancelled === true) result.cancelled = true;
            if (typeof res.error === 'string') result.error = res.error;
            resolve(result);
          },
          reject,
          timer
        });
        vscode.postMessage({ type: 'save-export', id, payload });
      });
    },
    async getInitialDocument(): Promise<string | null> {
      return initialDocText;
    }
  };
}

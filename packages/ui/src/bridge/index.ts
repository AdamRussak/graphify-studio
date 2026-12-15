import type { HostBridge } from '@graphify-studio/protocol';
import { createDevBridge } from './devBridge.js';
import { createOrcaBridge, type OrcaGlobal } from './orcaBridge.js';
import { createVscodeBridge, type VsCodeWebviewApi } from './vscodeBridge.js';

export { createDevBridge } from './devBridge.js';
export { createOrcaBridge } from './orcaBridge.js';
export { createVscodeBridge } from './vscodeBridge.js';

declare global {
  interface Window {
    orca?: OrcaGlobal;
    acquireVsCodeApi?: () => VsCodeWebviewApi;
  }
}

export function detectSurface(): 'panel' | 'editor' {
  if (typeof document !== 'undefined') {
    const root = document.getElementById('root');
    if (root?.dataset.surface === 'editor') return 'editor';
  }
  if (typeof window !== 'undefined') {
    if (window.location.pathname.endsWith('editor.html')) return 'editor';
    const params = new URLSearchParams(window.location.search);
    if (params.get('surface') === 'editor') return 'editor';
  }
  return 'panel';
}

export function detectHostBridge(surface: 'panel' | 'editor' = detectSurface()): HostBridge {
  if (typeof window !== 'undefined') {
    if (window.orca && window.orca.plugin) {
      return createOrcaBridge(window.orca, surface);
    }
    if (typeof window.acquireVsCodeApi === 'function') {
      return createVscodeBridge(window.acquireVsCodeApi, surface);
    }
  }
  return createDevBridge(surface);
}

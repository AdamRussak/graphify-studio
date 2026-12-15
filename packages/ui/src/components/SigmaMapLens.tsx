import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CompactMacroEdge,
  CompactMacroNode,
  GraphSummary,
  HostBridge,
  MacroPageResult
} from '@graphify-studio/protocol';
import Graph from 'graphology';
import { Maximize2, Pin, Waypoints, ZoomIn, ZoomOut } from 'lucide-react';
import Sigma from 'sigma';
import { compositeCanvasesToPngBase64 } from '../utils/exportHelpers.js';

interface SigmaMapLensProps {
  bridge: HostBridge;
  workspaceId: string;
  summary: GraphSummary;
  language?: string | null;
  folder?: string | null;
  selectedNodeId: string | null;
  selectedNodeLabel?: string | null;
  isSelectedPinned?: boolean;
  focusNodeSignal?: { id: string; seq: number } | null;
  focusCommunitySignal?: { id: string | null; seq: number } | null;
  onSelectNode: (nodeId: string) => void;
  onOpenInDag: (nodeId: string) => void;
  onTogglePin?: (nodeId: string, label: string) => void;
  onRegisterExport: (fn: (() => Promise<void>) | null) => void;
  onToast: (message: string) => void;
}

function resolveForegroundColor(): string {
  if (typeof document !== 'undefined' && typeof getComputedStyle === 'function') {
    const fg = getComputedStyle(document.documentElement).getPropertyValue('--gs-fg').trim();
    if (fg) return fg;
    if (document.documentElement.classList.contains('light')) return '#0f172a';
  }
  return '#e2e8f0';
}

function hasWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function SigmaMapLens({
  bridge,
  workspaceId,
  summary,
  language,
  folder,
  selectedNodeId,
  selectedNodeLabel,
  isSelectedPinned,
  focusNodeSignal,
  focusCommunitySignal,
  onSelectNode,
  onOpenInDag,
  onTogglePin,
  onRegisterExport,
  onToast
}: SigmaMapLensProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sigmaRef = useRef<Sigma | null>(null);
  const graphRef = useRef<Graph | null>(null);
  const hoveredNodeRef = useRef<string | null>(null);
  const hoveredNeighborsRef = useRef<Set<string>>(new Set());
  const selectedNodeRef = useRef<string | null>(selectedNodeId);
  selectedNodeRef.current = selectedNodeId;

  const [selectedCommunities, setSelectedCommunities] = useState<string[]>([]);
  const [includeInferred, setIncludeInferred] = useState(true);
  const [includeRationale, setIncludeRationale] = useState(true);
  const [includeExternal, setIncludeExternal] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [graphStats, setGraphStats] = useState<{ nodes: number; edges: number; mode: 'full' | 'supergraph' }>({
    nodes: 0,
    edges: 0,
    mode: 'full'
  });

  useEffect(() => {
    setSelectedCommunities([]);
  }, [workspaceId]);

  useEffect(() => {
    if (!focusCommunitySignal) return;
    setSelectedCommunities(focusCommunitySignal.id ? [focusCommunitySignal.id] : []);
  }, [focusCommunitySignal]);

  const communityColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of summary.communities) {
      map.set(c.id, c.color);
    }
    return map;
  }, [summary.communities]);

  const toggleCommunity = (cid: string): void => {
    setSelectedCommunities((prev) =>
      prev.includes(cid) ? prev.filter((item) => item !== cid) : [...prev, cid]
    );
  };

  // Load paginated macro graph into Graphology + Sigma
  useEffect(() => {
    let cancelled = false;

    const loadPages = async (): Promise<void> => {
      setWebglError(null);
      setLoadingProgress('Loading map...');
      const allNodes: CompactMacroNode[] = [];
      const allEdges: CompactMacroEdge[] = [];
      let cursor: string | null | undefined = undefined;
      let mode: 'full' | 'supergraph' = 'full';
      let safety = 0;

      try {
        do {
          const page: MacroPageResult = await bridge.request('graph.macroPage', {
            workspaceId,
            cursor: cursor ?? undefined,
            limit: 600,
            communityIds: selectedCommunities.length > 0 ? selectedCommunities : undefined,
            includeInferred,
            includeRationale,
            includeExternal,
            language: language || undefined,
            folder: folder || undefined
          });
          if (cancelled) return;
          mode = page.mode;
          allNodes.push(...page.nodes);
          allEdges.push(...page.edges);
          cursor = page.nextCursor;
          safety += 1;
          setLoadingProgress(
            cursor
              ? `Loading page ${page.page + 1}/${page.totalPages} (${allNodes.length}/${page.totalNodes} nodes)`
              : null
          );
        } while (cursor && safety < 100);
      } catch (err) {
        if (!cancelled) {
          setLoadingProgress(null);
          setWebglError(err instanceof Error ? err.message : 'Failed to load macro graph');
        }
        return;
      }

      if (cancelled) return;
      setGraphStats({ nodes: allNodes.length, edges: allEdges.length, mode });

      const g = new Graph({ multi: false, allowSelfLoops: false, type: 'directed' });
      for (const n of allNodes) {
        if (g.hasNode(n.id)) continue;
        const color = communityColorMap.get(n.c) ?? '#38bdf8';
        const size = n.t === 'community' ? Math.max(8, Math.min(26, 5 + Math.sqrt(n.d) * 1.4)) : Math.max(3, Math.min(14, 2.5 + Math.log1p(n.d) * 2.1));
        g.addNode(n.id, {
          label: n.l,
          x: n.x,
          y: n.y,
          size,
          color,
          community: n.c,
          fileType: n.t,
          sourceFile: n.f
        });
      }

      for (const e of allEdges) {
        if (e.s === e.t || !g.hasNode(e.s) || !g.hasNode(e.t)) continue;
        if (g.hasEdge(e.s, e.t)) continue;
        g.addEdge(e.s, e.t, {
          relation: e.r,
          inferred: Boolean(e.inf),
          size: e.inf ? 0.9 : 1.2,
          color: e.inf ? 'rgba(245, 158, 11, 0.55)' : 'rgba(148, 163, 184, 0.38)'
        });
      }

      graphRef.current = g;

      if (sigmaRef.current) {
        sigmaRef.current.kill();
        sigmaRef.current = null;
      }

      const container = containerRef.current;
      if (!container) return;

      if (!hasWebGLSupport()) {
        setWebglError('WebGL is unavailable in this environment. Switch to Call Flow DAG or Risk Radar.');
        return;
      }

      try {
        const renderer = new Sigma(g, container, {
          renderLabels: true,
          renderEdgeLabels: false,
          labelDensity: 0.14,
          labelRenderedSizeThreshold: 6,
          zIndex: true,
          allowInvalidContainer: true,
          labelColor: { color: resolveForegroundColor() },
          defaultEdgeType: 'arrow',
          nodeReducer: (node, data) => {
            const hovered = hoveredNodeRef.current;
            const selected = selectedNodeRef.current;
            const res = { ...data };
            if (selected && node === selected) {
              res.highlighted = true;
              res.zIndex = 2;
            }
            if (hovered) {
              if (node === hovered || hoveredNeighborsRef.current.has(node)) {
                res.highlighted = true;
                res.zIndex = 2;
              } else {
                res.color = 'rgba(100, 116, 139, 0.22)';
                res.label = '';
                res.zIndex = 0;
              }
            }
            return res;
          },
          edgeReducer: (edge, data) => {
            const hovered = hoveredNodeRef.current;
            const res = { ...data };
            if (hovered) {
              const src = g.source(edge);
              const dst = g.target(edge);
              if (src === hovered || dst === hovered) {
                res.color = data.inferred ? '#f59e0b' : '#38bdf8';
                res.size = 2;
                res.zIndex = 2;
              } else {
                res.hidden = true;
              }
            }
            return res;
          }
        });

        renderer.on('clickNode', ({ node }) => {
          if (mode === 'supergraph' && node.startsWith('community:')) {
            const cid = node.slice('community:'.length);
            setSelectedCommunities([cid]);
            return;
          }
          onSelectNode(node);
        });

        renderer.on('enterNode', ({ node }) => {
          hoveredNodeRef.current = node;
          hoveredNeighborsRef.current = new Set(g.neighbors(node));
          renderer.refresh({ skipIndexation: true });
        });

        renderer.on('leaveNode', () => {
          hoveredNodeRef.current = null;
          hoveredNeighborsRef.current = new Set();
          renderer.refresh({ skipIndexation: true });
        });

        sigmaRef.current = renderer;
      } catch (err) {
        setWebglError(
          err instanceof Error
            ? `WebGL renderer unavailable: ${err.message}`
            : 'WebGL renderer unavailable'
        );
      }
    };

    void loadPages();

    return () => {
      cancelled = true;
      if (sigmaRef.current) {
        sigmaRef.current.kill();
        sigmaRef.current = null;
      }
    };
  }, [
    bridge,
    workspaceId,
    selectedCommunities,
    includeInferred,
    includeRationale,
    includeExternal,
    language,
    folder,
    communityColorMap,
    onSelectNode
  ]);

  // Refresh highlight when selectedNodeId changes
  useEffect(() => {
    sigmaRef.current?.refresh({ skipIndexation: true });
  }, [selectedNodeId]);

  // Animate camera to focused node when requested
  useEffect(() => {
    if (!focusNodeSignal || !sigmaRef.current || !graphRef.current) return;
    if (!graphRef.current.hasNode(focusNodeSignal.id)) return;
    const display = sigmaRef.current.getNodeDisplayData(focusNodeSignal.id);
    if (display) {
      void sigmaRef.current.getCamera().animate(
        { x: display.x, y: display.y, ratio: 0.25 },
        { duration: 300 }
      );
    }
  }, [focusNodeSignal]);

  const handleExportPng = useCallback(async () => {
    const renderer = sigmaRef.current;
    const container = containerRef.current;
    if (!renderer || !container) {
      onToast('Map canvas is not active to export.');
      return;
    }
    renderer.refresh({ skipIndexation: true });
    const canvases = Object.values(renderer.getCanvases());
    const rect = container.getBoundingClientRect();
    const width = Math.max(1, Math.round(canvases[0]?.width ?? rect.width));
    const height = Math.max(1, Math.round(canvases[0]?.height ?? rect.height));
    const base64 = compositeCanvasesToPngBase64(canvases, width, height);
    if (!base64) {
      onToast('Unable to compose PNG from WebGL canvas.');
      return;
    }
    const res = await bridge.saveExport({
      filename: `graphify-map-${workspaceId}.png`,
      mimeType: 'image/png',
      content: base64,
      encoding: 'base64'
    });
    if (res.saved) {
      onToast(`Exported graphify-map-${workspaceId}.png`);
    }
  }, [bridge, workspaceId, onToast]);

  useEffect(() => {
    onRegisterExport(handleExportPng);
    return () => onRegisterExport(null);
  }, [onRegisterExport, handleExportPng]);

  const handleResetCamera = (): void => {
    void sigmaRef.current?.getCamera().animatedReset({ duration: 220 });
  };

  const handleZoom = (direction: 'in' | 'out'): void => {
    const camera = sigmaRef.current?.getCamera();
    if (!camera) return;
    if (direction === 'in') {
      void camera.animatedZoom({ duration: 180 });
    } else {
      void camera.animatedUnzoom({ duration: 180 });
    }
  };

  return (
    <div className="gs-canvas-stage">
      <div className="gs-lens-toolbar">
        <div className="gs-chip-scroll" role="group" aria-label="Community filters">
          <button
            type="button"
            className="gs-chip"
            aria-pressed={selectedCommunities.length === 0}
            onClick={() => setSelectedCommunities([])}
          >
            All ({summary.stats.communities})
          </button>
          {summary.communities.slice(0, 14).map((c) => (
            <button
              key={c.id}
              type="button"
              className="gs-chip"
              aria-pressed={selectedCommunities.includes(c.id)}
              onClick={() => toggleCommunity(c.id)}
              title={c.label}
            >
              <span className="gs-swatch" style={{ background: c.color }} aria-hidden="true" />
              <span>{c.label}</span>
              <span style={{ opacity: 0.7 }}>({c.nodeCount})</span>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginInlineStart: 'auto', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="gs-chip"
            aria-pressed={includeInferred}
            onClick={() => setIncludeInferred((v) => !v)}
          >
            INFERRED
          </button>
          <button
            type="button"
            className="gs-chip"
            aria-pressed={includeRationale}
            onClick={() => setIncludeRationale((v) => !v)}
          >
            Rationale
          </button>
          <button
            type="button"
            className="gs-chip"
            aria-pressed={includeExternal}
            onClick={() => setIncludeExternal((v) => !v)}
          >
            External
          </button>
        </div>
      </div>

      <div className="gs-sigma-viewport">
        {loadingProgress && (
          <div className="gs-progress-pill" role="status" aria-live="polite">
            {loadingProgress}
          </div>
        )}

        {webglError ? (
          <div className="gs-status-center">
            <div className="gs-status-card">
              <h3 style={{ margin: 0, fontSize: 14 }}>WebGL Community Map Unavailable</h3>
              <p style={{ margin: 0, color: 'var(--gs-muted)' }}>{webglError}</p>
              <p style={{ margin: 0, fontSize: 12 }}>
                Indexed {graphStats.nodes} nodes and {graphStats.edges} edges ({graphStats.mode} mode).
              </p>
            </div>
          </div>
        ) : (
          <div ref={containerRef} style={{ inlineSize: '100%', blockSize: '100%' }} />
        )}

        <div className="gs-sigma-overlay-controls">
          <button type="button" className="gs-btn" onClick={() => handleZoom('in')} aria-label="Zoom in">
            <ZoomIn size={13} aria-hidden="true" />
          </button>
          <button type="button" className="gs-btn" onClick={() => handleZoom('out')} aria-label="Zoom out">
            <ZoomOut size={13} aria-hidden="true" />
          </button>
          <button type="button" className="gs-btn" onClick={handleResetCamera} aria-label="Reset camera">
            <Maximize2 size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
          {selectedNodeId && (
            <button
              type="button"
              className="gs-btn gs-btn--primary"
              onClick={() => onOpenInDag(selectedNodeId)}
            >
              <Waypoints size={13} aria-hidden="true" />
              <span>Open in Call-Flow DAG</span>
            </button>
          )}
          {selectedNodeId && onTogglePin && (
            <button
              type="button"
              className={`gs-btn${isSelectedPinned ? ' gs-btn--active' : ''}`}
              aria-pressed={Boolean(isSelectedPinned)}
              onClick={() => {
                const resolvedLabel =
                  selectedNodeLabel ??
                  (graphRef.current?.hasNode(selectedNodeId)
                    ? String(graphRef.current.getNodeAttribute(selectedNodeId, 'label'))
                    : selectedNodeId);
                onTogglePin(selectedNodeId, resolvedLabel);
              }}
            >
              <Pin size={13} aria-hidden="true" />
              <span>{isSelectedPinned ? 'Unpin Selected' : 'Pin Selected'}</span>
            </button>
          )}
        </div>

        <div className="gs-legend-bar" aria-label="Map summary legend">
          <span>
            {graphStats.mode === 'supergraph' ? 'Supergraph' : 'Full'}: {graphStats.nodes} nodes · {graphStats.edges} edges
          </span>
          <span style={{ color: 'var(--gs-extracted)' }}>● Extracted</span>
          <span style={{ color: 'var(--gs-inferred)' }}>● Inferred</span>
        </div>
      </div>
    </div>
  );
}

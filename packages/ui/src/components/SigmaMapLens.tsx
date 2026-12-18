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
import { saveExportWithToast } from '../utils/saveExportToast.js';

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

function isLightThemeActive(): boolean {
  if (typeof document === 'undefined') return false;
  return (
    document.documentElement.classList.contains('light') ||
    document.documentElement.dataset.theme === 'light'
  );
}

function getEdgePalette(edgeCount: number, light: boolean): {
  extractedColor: string;
  inferredColor: string;
  extractedSize: number;
  inferredSize: number;
  highlightExtracted: string;
  highlightInferred: string;
} {
  let extAlpha = 0.42;
  let infAlpha = 0.55;
  let extSize = 1.1;
  let infSize = 0.9;

  if (edgeCount > 2500) {
    extAlpha = light ? 0.08 : 0.06;
    infAlpha = light ? 0.11 : 0.09;
    extSize = 0.45;
    infSize = 0.4;
  } else if (edgeCount > 600) {
    extAlpha = light ? 0.18 : 0.14;
    infAlpha = light ? 0.24 : 0.20;
    extSize = 0.7;
    infSize = 0.6;
  } else if (edgeCount > 200) {
    extAlpha = light ? 0.28 : 0.24;
    infAlpha = light ? 0.36 : 0.32;
    extSize = 0.9;
    infSize = 0.75;
  }

  return {
    extractedColor: light
      ? `rgba(71, 85, 105, ${extAlpha})`
      : `rgba(148, 163, 184, ${extAlpha})`,
    inferredColor: light
      ? `rgba(217, 119, 6, ${infAlpha})`
      : `rgba(245, 158, 11, ${infAlpha})`,
    extractedSize: extSize,
    inferredSize: infSize,
    highlightExtracted: light ? '#0284c7' : '#38bdf8',
    highlightInferred: light ? '#d97706' : '#fbbf24'
  };
}

function buildClusterAggregation(
  allNodes: CompactMacroNode[],
  allEdges: CompactMacroEdge[],
  communityLabelMap: Map<string, string>
): { nodes: CompactMacroNode[]; edges: CompactMacroEdge[] } {
  const groups = new Map<
    string,
    { sumX: number; sumY: number; count: number; degreeSum: number }
  >();
  const nodeToComm = new Map<string, string>();

  for (const n of allNodes) {
    nodeToComm.set(n.id, n.c);
    const prev = groups.get(n.c);
    if (prev) {
      prev.sumX += n.x;
      prev.sumY += n.y;
      prev.count += 1;
      prev.degreeSum += n.d;
    } else {
      groups.set(n.c, { sumX: n.x, sumY: n.y, count: 1, degreeSum: n.d });
    }
  }

  const clusterNodes: CompactMacroNode[] = [];
  for (const [cid, grp] of groups.entries()) {
    const labelBase = communityLabelMap.get(cid) ?? `Community ${cid}`;
    clusterNodes.push({
      id: `community:${cid}`,
      l: `${labelBase} (${grp.count})`,
      c: cid,
      t: 'community',
      d: grp.count,
      x: grp.sumX / grp.count,
      y: grp.sumY / grp.count
    });
  }

  const edgeAgg = new Map<string, { s: string; t: string; count: number; hasInferred: boolean }>();
  for (const e of allEdges) {
    const sc = nodeToComm.get(e.s);
    const tc = nodeToComm.get(e.t);
    if (!sc || !tc || sc === tc) continue;
    const key = `${sc}->${tc}`;
    const prev = edgeAgg.get(key);
    if (prev) {
      prev.count += 1;
      if (e.inf) prev.hasInferred = true;
    } else {
      edgeAgg.set(key, {
        s: `community:${sc}`,
        t: `community:${tc}`,
        count: 1,
        hasInferred: Boolean(e.inf)
      });
    }
  }

  const clusterEdges: CompactMacroEdge[] = Array.from(edgeAgg.values()).map((e) => ({
    s: e.s,
    t: e.t,
    r: 'connects',
    inf: e.hasInferred ? 1 : undefined,
    w: e.count
  }));

  return { nodes: clusterNodes, edges: clusterEdges };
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
  const selectedNeighborsRef = useRef<Set<string>>(new Set());
  selectedNodeRef.current = selectedNodeId;

  const [selectedCommunities, setSelectedCommunities] = useState<string[]>([]);
  const [viewPreference, setViewPreference] = useState<'auto' | 'clusters' | 'symbols'>('auto');
  const [includeInferred, setIncludeInferred] = useState(true);
  const [includeRationale, setIncludeRationale] = useState(true);
  const [includeExternal, setIncludeExternal] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [graphStats, setGraphStats] = useState<{
    nodes: number;
    edges: number;
    mode: 'full' | 'supergraph' | 'clusters';
    rawNodes: number;
    rawEdges: number;
  }>({
    nodes: 0,
    edges: 0,
    mode: 'full',
    rawNodes: 0,
    rawEdges: 0
  });

  useEffect(() => {
    setSelectedCommunities([]);
    setViewPreference('auto');
  }, [workspaceId]);

  useEffect(() => {
    if (!focusCommunitySignal) return;
    setSelectedCommunities(focusCommunitySignal.id ? [focusCommunitySignal.id] : []);
  }, [focusCommunitySignal]);

  const { communityColorMap, communityLabelMap } = useMemo(() => {
    const colorMap = new Map<string, string>();
    const labelMap = new Map<string, string>();
    for (const c of summary.communities) {
      colorMap.set(c.id, c.color);
      labelMap.set(c.id, c.label);
    }
    return { communityColorMap: colorMap, communityLabelMap: labelMap };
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

      const shouldCluster =
        mode === 'full' &&
        selectedCommunities.length === 0 &&
        (viewPreference === 'clusters' || (viewPreference === 'auto' && allNodes.length > 800));

      const displayData = shouldCluster
        ? buildClusterAggregation(allNodes, allEdges, communityLabelMap)
        : { nodes: allNodes, edges: allEdges };
      const effectiveMode: 'full' | 'supergraph' | 'clusters' = shouldCluster ? 'clusters' : mode;
      const isClusterLike = effectiveMode === 'clusters' || effectiveMode === 'supergraph';

      setGraphStats({
        nodes: displayData.nodes.length,
        edges: displayData.edges.length,
        mode: effectiveMode,
        rawNodes: allNodes.length,
        rawEdges: allEdges.length
      });

      const g = new Graph({ multi: false, allowSelfLoops: false, type: 'directed' });
      for (const n of displayData.nodes) {
        if (g.hasNode(n.id)) continue;
        const color = communityColorMap.get(n.c) ?? '#38bdf8';
        const size =
          n.t === 'community'
            ? Math.max(7, Math.min(26, 5 + Math.sqrt(n.d) * 1.4))
            : Math.max(3, Math.min(13, 2.5 + Math.log1p(n.d) * 1.9));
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

      const light = isLightThemeActive();
      const edgePalette = getEdgePalette(displayData.edges.length, light);

      for (const e of displayData.edges) {
        if (e.s === e.t || !g.hasNode(e.s) || !g.hasNode(e.t)) continue;
        if (g.hasEdge(e.s, e.t)) continue;
        const weightFactor = isClusterLike && e.w ? Math.min(2.4, 0.7 + Math.log1p(e.w) * 0.45) : 1;
        g.addEdge(e.s, e.t, {
          relation: e.r,
          inferred: Boolean(e.inf),
          size: (e.inf ? edgePalette.inferredSize : edgePalette.extractedSize) * weightFactor,
          color: e.inf ? edgePalette.inferredColor : edgePalette.extractedColor
        });
      }

      graphRef.current = g;
      if (selectedNodeRef.current && g.hasNode(selectedNodeRef.current)) {
        selectedNeighborsRef.current = new Set(g.neighbors(selectedNodeRef.current));
      } else {
        selectedNeighborsRef.current = new Set();
      }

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
        const denseSymbols = !isClusterLike && displayData.nodes.length > 800;
        const renderer = new Sigma(g, container, {
          renderLabels: true,
          renderEdgeLabels: false,
          labelDensity: isClusterLike ? 0.45 : denseSymbols ? 0.08 : 0.18,
          labelRenderedSizeThreshold: isClusterLike ? 4 : denseSymbols ? 8 : 5,
          zIndex: true,
          allowInvalidContainer: true,
          labelColor: { color: resolveForegroundColor() },
          defaultEdgeType: displayData.edges.length > 500 ? 'line' : 'arrow',
          nodeReducer: (node, data) => {
            const hovered = hoveredNodeRef.current;
            const selected = selectedNodeRef.current;
            const activeCenter = hovered ?? (selected && g.hasNode(selected) ? selected : null);
            const activeNeighbors = hovered ? hoveredNeighborsRef.current : selectedNeighborsRef.current;
            const res = { ...data };

            if (activeCenter) {
              if (node === activeCenter || activeNeighbors.has(node)) {
                res.highlighted = true;
                res.zIndex = 2;
              } else {
                res.color = light ? 'rgba(148, 163, 184, 0.25)' : 'rgba(100, 116, 139, 0.16)';
                res.label = '';
                res.zIndex = 0;
              }
            }
            return res;
          },
          edgeReducer: (edge, data) => {
            const hovered = hoveredNodeRef.current;
            const selected = selectedNodeRef.current;
            const activeCenter = hovered ?? (selected && g.hasNode(selected) ? selected : null);
            const res = { ...data };
            if (activeCenter) {
              const src = g.source(edge);
              const dst = g.target(edge);
              if (src === activeCenter || dst === activeCenter) {
                res.color = data.inferred
                  ? edgePalette.highlightInferred
                  : edgePalette.highlightExtracted;
                res.size = 1.8;
                res.zIndex = 2;
              } else {
                res.hidden = true;
              }
            }
            return res;
          }
        });

        renderer.on('clickNode', ({ node }) => {
          if (isClusterLike && node.startsWith('community:')) {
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
    viewPreference,
    communityColorMap,
    communityLabelMap,
    onSelectNode
  ]);

  // Refresh highlight when selectedNodeId changes
  useEffect(() => {
    const g = graphRef.current;
    if (g && selectedNodeId && g.hasNode(selectedNodeId)) {
      selectedNeighborsRef.current = new Set(g.neighbors(selectedNodeId));
    } else {
      selectedNeighborsRef.current = new Set();
    }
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
    const filename = `graphify-map-${workspaceId}.png`;
    await saveExportWithToast(
      () =>
        bridge.saveExport({
          filename,
          mimeType: 'image/png',
          content: base64,
          encoding: 'base64'
        }),
      filename,
      onToast
    );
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
          {selectedCommunities.length === 0 && summary.stats.communities > 1 && graphStats.mode !== 'supergraph' && (
            <>
              <button
                type="button"
                className="gs-chip"
                aria-pressed={graphStats.mode === 'clusters'}
                onClick={() => setViewPreference('clusters')}
                title="Group symbols into community clusters"
              >
                Clusters
              </button>
              <button
                type="button"
                className="gs-chip"
                aria-pressed={graphStats.mode === 'full'}
                onClick={() => setViewPreference('symbols')}
                title="Show all individual symbols"
              >
                Symbols
              </button>
            </>
          )}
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
            {graphStats.mode === 'supergraph'
              ? `Supergraph: ${graphStats.nodes} clusters`
              : graphStats.mode === 'clusters'
                ? `Clusters: ${graphStats.nodes} (${graphStats.rawNodes} symbols)`
                : `Full: ${graphStats.nodes} nodes · ${graphStats.edges} edges`}
          </span>
          <span style={{ color: 'var(--gs-extracted)' }}>● Extracted</span>
          <span style={{ color: 'var(--gs-inferred)' }}>● Inferred</span>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  GraphSummary,
  HostBridge,
  SubgraphMode,
  SubgraphNode,
  SubgraphResult
} from '@graphify-studio/protocol';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
  type ReactFlowInstance
} from '@xyflow/react';
import ELK from 'elkjs/lib/elk.bundled.js';
import { Maximize2 } from 'lucide-react';
import { serializeDagToSvg } from '../utils/exportHelpers.js';
import { saveExportWithToast } from '../utils/saveExportToast.js';
import { applyElkLayout, toFlowElements, type FlowNodeCardData } from '../utils/flowTransform.js';
import { ChatTransferMenu } from './ChatTransferMenu.js';
import { GraphNodeCard } from './GraphNodeCard.js';

const elk = new ELK();
const nodeTypes = { graphNodeCard: GraphNodeCard };

interface FlowDagLensProps {
  bridge: HostBridge;
  workspaceId: string;
  summary: GraphSummary;
  language?: string | null;
  folder?: string | null;
  mode: SubgraphMode;
  onChangeMode: (mode: SubgraphMode) => void;
  focusNodeId: string | null;
  onChangeFocusNode: (nodeId: string) => void;
  externalTargetNodeId?: string | null;
  communityId: string | null;
  onChangeCommunityId: (cid: string) => void;
  pinnedIds: Set<string>;
  onTogglePin: (nodeId: string, label: string) => void;
  onSelectNode: (nodeId: string) => void;
  onOpenEditor: (sourceFile: string, line?: number) => void;
  onRegisterExport: (fn: (() => Promise<void>) | null) => void;
  onToast: (message: string) => void;
}

export function FlowDagLens({
  bridge,
  workspaceId,
  summary,
  language,
  folder,
  mode,
  onChangeMode,
  focusNodeId,
  onChangeFocusNode,
  externalTargetNodeId,
  communityId,
  onChangeCommunityId,
  pinnedIds,
  onTogglePin,
  onSelectNode,
  onOpenEditor,
  onRegisterExport,
  onToast
}: FlowDagLensProps) {
  const [depth, setDepth] = useState<number>(2);
  const [includeInferred, setIncludeInferred] = useState(true);
  const [selectedRelations, setSelectedRelations] = useState<string[]>([]);
  const [targetNodeId, setTargetNodeId] = useState<string>(
    () => externalTargetNodeId ?? summary.gods[1]?.id ?? summary.gods[0]?.id ?? ''
  );
  const [subgraph, setSubgraph] = useState<SubgraphResult | null>(null);
  const [flowNodes, setFlowNodes] = useState<Array<Node<FlowNodeCardData>>>([]);
  const [flowEdges, setFlowEdges] = useState<Edge[]>([]);
  const [isLayouting, setIsLayouting] = useState(false);
  const rfInstanceRef = useRef<ReactFlowInstance<Node<FlowNodeCardData>, Edge> | null>(null);
  const pinnedIdsRef = useRef(pinnedIds);
  pinnedIdsRef.current = pinnedIds;
  const onTogglePinRef = useRef(onTogglePin);
  onTogglePinRef.current = onTogglePin;

  useEffect(() => {
    setSelectedRelations([]);
  }, [workspaceId]);

  // Replace the target only when the workspace or the external target changes.
  // A summary refresh keeps a picked target, and fills gods[1] only while none is set.
  const targetScopeRef = useRef({ workspaceId, externalTargetNodeId });
  useEffect(() => {
    const previous = targetScopeRef.current;
    const scopeChanged =
      previous.workspaceId !== workspaceId || previous.externalTargetNodeId !== externalTargetNodeId;
    targetScopeRef.current = { workspaceId, externalTargetNodeId };
    const fallback = externalTargetNodeId ?? summary.gods[1]?.id ?? summary.gods[0]?.id ?? '';
    if (scopeChanged) {
      setTargetNodeId(fallback);
      return;
    }
    setTargetNodeId((current) => current || fallback);
  }, [workspaceId, externalTargetNodeId, summary.gods]);

  const effectiveFocusId =
    focusNodeId ?? summary.defaultFocusNodeId ?? summary.gods[0]?.id ?? '';
  const effectiveCommunityId = communityId ?? summary.communities[0]?.id ?? '';

  const communityColors = useMemo(() => {
    const out: Record<string, string> = {};
    for (const c of summary.communities) {
      out[c.id] = c.color;
    }
    return out;
  }, [summary.communities]);

  const availableRelations = useMemo(
    () =>
      Object.entries(summary.stats.relations)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 7)
        .map(([rel]) => rel),
    [summary.stats.relations]
  );

  const toggleRelation = (rel: string): void => {
    setSelectedRelations((prev) =>
      prev.includes(rel) ? prev.filter((item) => item !== rel) : [...prev, rel]
    );
  };

  const requestedRelations = useMemo(
    () => selectedRelations.filter((relation) => availableRelations.includes(relation)),
    [selectedRelations, availableRelations]
  );

  useEffect(() => {
    let cancelled = false;

    const loadAndLayout = async (): Promise<void> => {
      setIsLayouting(true);
      try {
        const res = await bridge.request('graph.subgraph', {
          workspaceId,
          mode,
          nodeId: mode === 'community' ? undefined : effectiveFocusId || undefined,
          targetNodeId: mode === 'path' ? targetNodeId || undefined : undefined,
          communityId: mode === 'community' ? effectiveCommunityId || undefined : undefined,
          depth,
          relations: requestedRelations.length > 0 ? requestedRelations : undefined,
          includeInferred,
          maxNodes: 120,
          language: language || undefined,
          folder: folder || undefined
        });
        if (cancelled) return;
        setSubgraph(res);

        const bundle = toFlowElements(res, communityColors, {
          pinnedIds: pinnedIdsRef.current,
          onInspect: onSelectNode,
          onOpenEditor: (n: SubgraphNode) => {
            if (!n.sourceFile) return;
            const match = n.sourceLocation?.match(/(\d+)/);
            const line = match ? Number.parseInt(match[1], 10) : undefined;
            onOpenEditor(n.sourceFile, line);
          },
          onCenter: (id: string) => {
            onChangeFocusNode(id);
            if (mode === 'community') onChangeMode('ego');
          },
          onTogglePin: (id: string, label: string) => onTogglePinRef.current(id, label)
        });

        let positioned = bundle.nodes;
        if (bundle.nodes.length > 0) {
          try {
            const laidOut = await elk.layout(bundle.elkGraph);
            if (!cancelled) {
              positioned = applyElkLayout(bundle.nodes, laidOut);
            }
          } catch {
            // Fallback grid positions already populated by toFlowElements
          }
        }
        if (cancelled) return;
        setFlowNodes(positioned);
        setFlowEdges(bundle.edges);
        requestAnimationFrame(() => {
          void rfInstanceRef.current?.fitView({ padding: 0.16, duration: 200 });
        });
      } catch (err) {
        if (!cancelled) {
          onToast(err instanceof Error ? err.message : 'Failed to build subgraph');
        }
      } finally {
        if (!cancelled) setIsLayouting(false);
      }
    };

    void loadAndLayout();
    return () => {
      cancelled = true;
    };
  }, [
    bridge,
    workspaceId,
    mode,
    effectiveFocusId,
    targetNodeId,
    effectiveCommunityId,
    depth,
    requestedRelations,
    includeInferred,
    language,
    folder,
    communityColors,
    onSelectNode,
    onOpenEditor,
    onChangeFocusNode,
    onChangeMode,
    onToast
  ]);

  useEffect(() => {
    setFlowNodes((prev) =>
      prev.map((n) => ({
        ...n,
        data: {
          ...n.data,
          isPinned: pinnedIds.has(n.id)
        }
      }))
    );
  }, [pinnedIds]);

  const handleExportSvg = useCallback(async () => {
    const svg = serializeDagToSvg(flowNodes, flowEdges, `Graphify ${mode.toUpperCase()} DAG`);
    const filename = `graphify-${mode}-${workspaceId}.svg`;
    await saveExportWithToast(
      () =>
        bridge.saveExport({
          filename,
          mimeType: 'image/svg+xml',
          content: svg,
          encoding: 'utf8'
        }),
      filename,
      onToast
    );
  }, [flowNodes, flowEdges, mode, bridge, workspaceId, onToast]);

  useEffect(() => {
    onRegisterExport(handleExportSvg);
    return () => onRegisterExport(null);
  }, [onRegisterExport, handleExportSvg]);

  const pathCandidates = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of summary.gods) map.set(g.id, g.label);
    for (const c of summary.communities) {
      for (const n of c.topNodes) map.set(n.id, n.label);
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [summary.gods, summary.communities]);

  return (
    <div className="gs-canvas-stage">
      <div className="gs-lens-toolbar">
        <div className="gs-nav-tabs" role="tablist" aria-label="DAG modes">
          {(
            [
              ['ego', 'Ego Graph'],
              ['blast', 'Blast Radius'],
              ['community', 'Community Drill-Down'],
              ['path', 'Shortest Path']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              className="gs-tab"
              onClick={() => onChangeMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {(mode === 'ego' || mode === 'blast') && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} role="group" aria-label="Traversal depth">
            <span style={{ fontSize: 11, color: 'var(--gs-muted)' }}>Depth:</span>
            {[1, 2, 3].map((d) => (
              <button
                key={d}
                type="button"
                className="gs-chip"
                aria-pressed={depth === d}
                onClick={() => setDepth(d)}
              >
                {d}
              </button>
            ))}
          </div>
        )}

        {mode === 'community' && (
          <select
            aria-label="Community to drill down"
            className="gs-select"
            value={effectiveCommunityId}
            onChange={(e) => onChangeCommunityId(e.target.value)}
          >
            {summary.communities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({c.nodeCount})
              </option>
            ))}
          </select>
        )}

        {mode === 'path' && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--gs-muted)' }}>Target:</span>
            <select
              aria-label="Shortest path target symbol"
              className="gs-select"
              value={targetNodeId}
              onChange={(e) => setTargetNodeId(e.target.value)}
            >
              {pathCandidates.map((cand) => (
                <option key={cand.id} value={cand.id}>
                  {cand.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="gs-chip-scroll" role="group" aria-label="Relation filters">
          {availableRelations.map((rel) => (
            <button
              key={rel}
              type="button"
              className="gs-chip"
              aria-pressed={selectedRelations.includes(rel)}
              onClick={() => toggleRelation(rel)}
            >
              {rel}
            </button>
          ))}
          <button
            type="button"
            className="gs-chip"
            aria-pressed={includeInferred}
            onClick={() => setIncludeInferred((v) => !v)}
          >
            INFERRED
          </button>
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginInlineStart: 'auto' }}>
          <ChatTransferMenu
            bridge={bridge}
            workspaceId={workspaceId}
            packetRequest={{
              workspaceId,
              kind: 'subgraph',
              subgraphMode: mode,
              nodeId: mode === 'community' ? undefined : effectiveFocusId || undefined,
              targetNodeId: mode === 'path' ? targetNodeId || undefined : undefined,
              communityId: mode === 'community' ? effectiveCommunityId || undefined : undefined,
              depth,
              language: language || undefined,
              folder: folder || undefined
            }}
            defaultTemplate={mode === 'blast' ? 'refactor' : mode === 'path' ? 'trace' : 'explain'}
            onToast={onToast}
          />
          <button
            type="button"
            className="gs-btn"
            onClick={() => void rfInstanceRef.current?.fitView({ padding: 0.16, duration: 220 })}
          >
            <Maximize2 size={13} aria-hidden="true" />
            <span>Fit View</span>
          </button>
        </div>
      </div>

      <div className="gs-flow-viewport">
        {isLayouting && (
          <div className="gs-progress-pill" role="status" aria-live="polite">
            Laying out DAG...
          </div>
        )}

        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          onInit={(instance) => {
            rfInstanceRef.current = instance;
          }}
          onNodeClick={(_ev, node) => onSelectNode(node.id)}
          fitView
          minZoom={0.15}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} size={1} color="var(--gs-border)" />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            style={{ background: 'var(--gs-surface)', border: '1px solid var(--gs-border)' }}
            nodeColor={(n) => (n.data as FlowNodeCardData | undefined)?.communityColor ?? '#38bdf8'}
          />
        </ReactFlow>

        {subgraph && (
          <div className="gs-legend-bar">
            <span>
              {subgraph.nodes.length} nodes · {subgraph.edges.length} edges
              {subgraph.truncated ? ` (capped from ${subgraph.totalMatched})` : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

import type { SubgraphEdge, SubgraphNode, SubgraphResult } from '@graphify-studio/protocol';
import type { Edge, Node } from '@xyflow/react';
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk.bundled.js';

export const DAG_NODE_WIDTH = 224;
export const DAG_NODE_HEIGHT = 86;

export interface FlowNodeCardData extends Record<string, unknown> {
  node: SubgraphNode;
  communityColor: string;
  isFocus: boolean;
  isPinned: boolean;
  onInspect: (nodeId: string) => void;
  onOpenEditor: (node: SubgraphNode) => void;
  onCenter: (nodeId: string) => void;
  onTogglePin: (nodeId: string, label: string) => void;
}

export interface FlowElementCallbacks {
  pinnedIds?: Set<string>;
  onInspect: (nodeId: string) => void;
  onOpenEditor: (node: SubgraphNode) => void;
  onCenter: (nodeId: string) => void;
  onTogglePin?: (nodeId: string, label: string) => void;
}

export interface FlowElementsBundle {
  nodes: Array<Node<FlowNodeCardData>>;
  edges: Edge[];
  elkGraph: ElkNode;
}

function edgeColor(edge: SubgraphEdge): string {
  if (edge.confidence === 'INFERRED') return 'var(--gs-inferred)';
  if (edge.relation === 'tests') return 'var(--gs-success)';
  if (edge.relation === 'imports' || edge.relation === 'imports_from') return 'var(--gs-accent)';
  return 'var(--gs-extracted)';
}

export function toFlowElements(
  subgraph: SubgraphResult,
  communityColors: Record<string, string>,
  callbacks: FlowElementCallbacks
): FlowElementsBundle {
  const nodes: Array<Node<FlowNodeCardData>> = subgraph.nodes.map((n, index) => ({
    id: n.id,
    type: 'graphNodeCard',
    position: {
      x: (index % 4) * (DAG_NODE_WIDTH + 48),
      y: Math.floor(index / 4) * (DAG_NODE_HEIGHT + 36)
    },
    data: {
      node: n,
      communityColor: communityColors[n.community] ?? '#38bdf8',
      isFocus: n.id === subgraph.focusId || n.role === 'focus',
      isPinned: Boolean(callbacks.pinnedIds?.has(n.id)),
      onInspect: callbacks.onInspect,
      onOpenEditor: callbacks.onOpenEditor,
      onCenter: callbacks.onCenter,
      onTogglePin: callbacks.onTogglePin ?? (() => {})
    }
  }));

  const nodeIds = new Set(nodes.map((n) => n.id));
  const validEdges = subgraph.edges.filter(
    (e) => nodeIds.has(e.source) && nodeIds.has(e.target) && e.source !== e.target
  );

  const edges: Edge[] = validEdges.map((e) => {
    const inferred = e.confidence === 'INFERRED';
    const stroke = edgeColor(e);
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.relation,
      animated: inferred,
      style: {
        stroke,
        strokeWidth: inferred ? 1.5 : 2,
        strokeDasharray: inferred ? '5 4' : undefined
      },
      labelStyle: {
        fill: 'var(--gs-muted)',
        fontSize: 10,
        fontWeight: 500
      },
      labelBgStyle: {
        fill: 'var(--gs-bg)',
        fillOpacity: 0.88
      },
      data: {
        relation: e.relation,
        confidence: e.confidence,
        context: e.context
      }
    };
  });

  const elkChildren: ElkNode[] = nodes.map((n) => ({
    id: n.id,
    width: DAG_NODE_WIDTH,
    height: DAG_NODE_HEIGHT
  }));

  const elkEdges: ElkExtendedEdge[] = validEdges.map((e) => ({
    id: e.id,
    sources: [e.source],
    targets: [e.target]
  }));

  const elkGraph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.layered.spacing.nodeNodeBetweenLayers': '72',
      'elk.spacing.nodeNode': '28',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF'
    },
    children: elkChildren,
    edges: elkEdges
  };

  return { nodes, edges, elkGraph };
}

export function applyElkLayout(
  nodes: Array<Node<FlowNodeCardData>>,
  laidOut: ElkNode
): Array<Node<FlowNodeCardData>> {
  const coords = new Map<string, { x: number; y: number }>();
  for (const child of laidOut.children ?? []) {
    if (typeof child.x === 'number' && typeof child.y === 'number') {
      coords.set(child.id, { x: Math.round(child.x), y: Math.round(child.y) });
    }
  }
  return nodes.map((n) => {
    const pos = coords.get(n.id);
    return pos ? { ...n, position: pos } : n;
  });
}

import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { FlowNodeCardData } from '../utils/flowTransform.js';

function roleBadgeClass(role: string): string {
  if (role === 'focus') return 'gs-role-badge gs-role-badge--focus';
  if (role === 'test') return 'gs-role-badge gs-role-badge--test';
  if (role === 'affected') return 'gs-role-badge gs-role-badge--affected';
  return 'gs-role-badge';
}

export function GraphNodeCard({ data }: NodeProps) {
  const cardData = data as FlowNodeCardData;
  const { node, communityColor, isFocus, isPinned, onInspect, onOpenEditor, onCenter, onTogglePin } =
    cardData;
  const basename = node.sourceFile ? node.sourceFile.split('/').pop() ?? node.sourceFile : node.fileType;
  const loc = node.sourceLocation ? `:${node.sourceLocation}` : '';

  return (
    <div
      className={`gs-node-card${isFocus ? ' gs-node-card--focus' : ''}`}
      style={{ borderInlineStartColor: communityColor }}
    >
      <Handle type="target" position={Position.Left} style={{ opacity: 0.6 }} />

      <div className="gs-node-card-header">
        <span className="gs-node-card-title" title={node.label}>
          {node.label}
        </span>
        <span className={roleBadgeClass(node.role)}>{node.role.toUpperCase()}</span>
      </div>

      <div className="gs-node-card-meta">
        <span className="gs-file-pill" title={node.sourceFile ?? node.fileType}>
          {basename}
          {loc}
        </span>
        <span>deg {node.degree}</span>
      </div>

      <div className="gs-node-card-actions nodrag nopan">
        <button
          type="button"
          className="gs-mini-btn"
          onClick={(e) => {
            e.stopPropagation();
            onInspect(node.id);
          }}
        >
          Inspect
        </button>
        {node.sourceFile && (
          <button
            type="button"
            className="gs-mini-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenEditor(node);
            }}
          >
            Open
          </button>
        )}
        <button
          type="button"
          className="gs-mini-btn"
          onClick={(e) => {
            e.stopPropagation();
            onCenter(node.id);
          }}
        >
          Center
        </button>
        <button
          type="button"
          className={`gs-mini-btn${isPinned ? ' gs-mini-btn--active' : ''}`}
          aria-pressed={isPinned}
          onClick={(e) => {
            e.stopPropagation();
            onTogglePin(node.id, node.label);
          }}
        >
          {isPinned ? 'Pinned' : 'Pin'}
        </button>
      </div>

      <Handle type="source" position={Position.Right} style={{ opacity: 0.6 }} />
    </div>
  );
}

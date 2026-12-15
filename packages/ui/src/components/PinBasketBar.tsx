import type { HostBridge } from '@graphify-studio/protocol';
import { Pin, Trash2, X } from 'lucide-react';
import { ChatTransferMenu } from './ChatTransferMenu.js';

export interface PinnedNodeItem {
  id: string;
  label: string;
}

interface PinBasketBarProps {
  bridge: HostBridge;
  workspaceId: string;
  pinnedNodes: PinnedNodeItem[];
  language?: string | null;
  folder?: string | null;
  onRemove: (nodeId: string) => void;
  onClear: () => void;
  onSelectNode?: (nodeId: string) => void;
  onToast: (msg: string) => void;
}

export function PinBasketBar({
  bridge,
  workspaceId,
  pinnedNodes,
  language,
  folder,
  onRemove,
  onClear,
  onSelectNode,
  onToast
}: PinBasketBarProps) {
  if (pinnedNodes.length === 0) return null;

  const visible = pinnedNodes.slice(0, 8);
  const overflow = pinnedNodes.length - visible.length;

  return (
    <div className="gs-pin-basket" role="region" aria-label="Pinned symbols basket">
      <div className="gs-pin-basket-head">
        <Pin size={13} aria-hidden="true" style={{ color: 'var(--gs-accent)' }} />
        <span style={{ fontWeight: 600, fontSize: 12 }}>Pinned ({pinnedNodes.length})</span>
      </div>

      <div className="gs-pin-chip-list">
        {visible.map((item) => (
          <span key={item.id} className="gs-pin-chip">
            <button
              type="button"
              className="gs-pin-chip-label"
              onClick={() => onSelectNode?.(item.id)}
              title={item.label}
            >
              {item.label}
            </button>
            <button
              type="button"
              className="gs-pin-chip-remove"
              aria-label={`Unpin ${item.label}`}
              onClick={() => onRemove(item.id)}
            >
              <X size={11} aria-hidden="true" />
            </button>
          </span>
        ))}
        {overflow > 0 && <span className="gs-tag">+{overflow} more</span>}
      </div>

      <div className="gs-pin-basket-actions">
        <ChatTransferMenu
          bridge={bridge}
          workspaceId={workspaceId}
          packetRequest={{
            workspaceId,
            kind: 'pinned',
            nodeIds: pinnedNodes.map((n) => n.id),
            language: language || undefined,
            folder: folder || undefined
          }}
          defaultTemplate="trace"
          compact
          placement="up"
          label="Ask"
          onToast={onToast}
        />

        <button
          type="button"
          className="gs-mini-btn"
          onClick={onClear}
          aria-label="Clear pinned symbols"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <Trash2 size={11} aria-hidden="true" />
          <span>Clear</span>
        </button>
      </div>
    </div>
  );
}

import type { HostBridge, HostCapabilities, LinkedNodeRef, NodeDetail } from '@graphify-studio/protocol';
import { ExternalLink, Flame, LocateFixed, Pin, X } from 'lucide-react';
import { ChatTransferMenu } from './ChatTransferMenu.js';

interface InspectorDrawerProps {
  bridge: HostBridge;
  workspaceId: string;
  language?: string | null;
  folder?: string | null;
  detail: NodeDetail | null;
  loading: boolean;
  capabilities: HostCapabilities;
  isPinned: boolean;
  onTogglePin: (nodeId: string, label: string) => void;
  onClose: () => void;
  onOpenEditor: (sourceFile: string, line?: number) => void;
  onBlastRadius: (nodeId: string) => void;
  onFocusInMap: (nodeId: string) => void;
  onSelectNeighbor: (nodeId: string) => void;
  onToast: (message: string) => void;
}

function renderGroupList(
  heading: string,
  groups: Record<string, LinkedNodeRef[]>,
  onSelectNeighbor: (id: string) => void
) {
  const entries = Object.entries(groups);
  if (entries.length === 0) return null;

  return (
    <div className="gs-relation-group">
      <div className="gs-relation-heading">{heading}</div>
      {entries.map(([relation, refs]) => (
        <div key={relation} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontSize: 11, color: 'var(--gs-accent)', fontWeight: 600 }}>
            {relation} ({refs.length})
          </div>
          {refs.slice(0, 15).map((ref, idx) => (
            <button
              key={`${ref.id}-${idx}`}
              type="button"
              className="gs-row-btn"
              onClick={() => onSelectNeighbor(ref.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, inlineSize: '100%' }}>
                <span style={{ fontWeight: 500 }}>{ref.label}</span>
                <span
                  style={{
                    fontSize: 10,
                    color: ref.confidence === 'INFERRED' ? 'var(--gs-inferred)' : 'var(--gs-extracted)'
                  }}
                >
                  {ref.confidence}
                </span>
              </div>
              {ref.sourceFile && (
                <span style={{ fontFamily: 'var(--gs-font-mono)', fontSize: 10.5, color: 'var(--gs-muted)' }}>
                  {ref.sourceFile}
                  {ref.sourceLocation ? `:${ref.sourceLocation}` : ''}
                </span>
              )}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function InspectorDrawer({
  bridge,
  workspaceId,
  language,
  folder,
  detail,
  loading,
  capabilities,
  isPinned,
  onTogglePin,
  onClose,
  onOpenEditor,
  onBlastRadius,
  onFocusInMap,
  onSelectNeighbor,
  onToast
}: InspectorDrawerProps) {
  if (!detail && !loading) return null;

  return (
    <aside className="gs-drawer" aria-label="Node Inspector">
      <div className="gs-drawer-header">
        <div style={{ minInlineSize: 0 }}>
          <h2 style={{ margin: 0, fontSize: 14, wordBreak: 'break-word' }}>
            {loading ? 'Loading node...' : detail?.label}
          </h2>
          {detail?.sourceFile && (
            <div
              style={{
                fontFamily: 'var(--gs-font-mono)',
                fontSize: 11,
                color: 'var(--gs-muted)',
                wordBreak: 'break-all',
                marginBlockStart: 2
              }}
            >
              {detail.sourceFile}
              {detail.sourceLocation ? `:${detail.sourceLocation}` : ''}
            </div>
          )}
        </div>
        <button type="button" className="gs-btn" onClick={onClose} aria-label="Close inspector">
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      {detail && !loading && (
        <div className="gs-drawer-body">
          <div className="gs-tag-row">
            <span className="gs-tag">{detail.communityLabel}</span>
            <span className="gs-tag">{detail.fileType}</span>
            <span className="gs-tag">deg {detail.degree}</span>
            {detail.isCallable && <span className="gs-tag">callable</span>}
            {detail.isExternal && <span className="gs-tag">external</span>}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {detail.sourceFile && (
              <button
                type="button"
                className="gs-btn gs-btn--primary"
                onClick={() => onOpenEditor(detail.sourceFile!, detail.line)}
                title={
                  capabilities.lineJump
                    ? 'Open exact file and line in editor'
                    : 'Open file in editor (line location copied)'
                }
              >
                <ExternalLink size={13} aria-hidden="true" />
                <span>Open in Editor</span>
              </button>
            )}

            <button type="button" className="gs-btn" onClick={() => onBlastRadius(detail.id)}>
              <Flame size={13} aria-hidden="true" />
              <span>Blast Radius</span>
            </button>

            <button type="button" className="gs-btn" onClick={() => onFocusInMap(detail.id)}>
              <LocateFixed size={13} aria-hidden="true" />
              <span>Focus in Map</span>
            </button>

            <button
              type="button"
              className={`gs-btn${isPinned ? ' gs-btn--active' : ''}`}
              aria-pressed={isPinned}
              onClick={() => onTogglePin(detail.id, detail.label)}
            >
              <Pin size={13} aria-hidden="true" />
              <span>{isPinned ? 'Unpin' : 'Pin'}</span>
            </button>

            <ChatTransferMenu
              bridge={bridge}
              workspaceId={workspaceId}
              packetRequest={{
                workspaceId,
                kind: 'node',
                nodeId: detail.id,
                language: language || undefined,
                folder: folder || undefined
              }}
              defaultTemplate="explain"
              onToast={onToast}
            />
          </div>

          {renderGroupList('Incoming', detail.incoming, onSelectNeighbor)}
          {renderGroupList('Outgoing', detail.outgoing, onSelectNeighbor)}
        </div>
      )}
    </aside>
  );
}

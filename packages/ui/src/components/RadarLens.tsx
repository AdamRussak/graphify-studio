import type { GraphSummary, HostBridge } from '@graphify-studio/protocol';
import { AlertCircle, ArrowRight, Flame, Layers, Sparkles } from 'lucide-react';
import { ChatTransferMenu } from './ChatTransferMenu.js';

interface RadarLensProps {
  bridge: HostBridge;
  workspaceId: string;
  summary: GraphSummary;
  language?: string | null;
  folder?: string | null;
  onInspectInDag: (nodeId: string, mode?: 'ego' | 'blast') => void;
  onOpenCommunityInDag: (communityId: string) => void;
  onFocusInMap: (nodeId: string) => void;
  onSearchFile: (filePath: string) => void;
  onToast: (message: string) => void;
}

export function RadarLens({
  bridge,
  workspaceId,
  summary,
  language,
  folder,
  onInspectInDag,
  onOpenCommunityInDag,
  onFocusInMap,
  onSearchFile,
  onToast
}: RadarLensProps) {
  const { stats, freshness, gods, cycles, communities, surprises } = summary;
  const maxGodDegree = Math.max(1, ...gods.map((g) => g.degree));
  const totalConfLinks = Math.max(1, stats.extractedLinks + stats.inferredLinks);
  const extractedPct = Math.round((stats.extractedLinks / totalConfLinks) * 100);
  const inferredPct = 100 - extractedPct;

  const builtShort = freshness.builtAtCommit ? freshness.builtAtCommit.slice(0, 8) : 'n/a';
  const headShort = freshness.headCommit ? freshness.headCommit.slice(0, 8) : 'n/a';

  return (
    <div className="gs-radar-scroll">
      <section className="gs-kpi-grid" aria-label="Graph metrics">
        <div className="gs-kpi-card">
          <span className="gs-kpi-label">Nodes</span>
          <span className="gs-kpi-value">{stats.nodes.toLocaleString()}</span>
          <span className="gs-kpi-sub">{stats.files.toLocaleString()} source files</span>
        </div>

        <div className="gs-kpi-card">
          <span className="gs-kpi-label">Links</span>
          <span className="gs-kpi-value">{stats.links.toLocaleString()}</span>
          <span className="gs-kpi-sub">
            {Object.keys(stats.relations).length} relation types
          </span>
        </div>

        <div className="gs-kpi-card">
          <span className="gs-kpi-label">Communities</span>
          <span className="gs-kpi-value">{stats.communities}</span>
          <span className="gs-kpi-sub">
            {summary.superGraphThresholdExceeded ? 'Supergraph mode active' : 'Full map mode'}
          </span>
        </div>

        <div className="gs-kpi-card">
          <span className="gs-kpi-label">Extracted vs Inferred</span>
          <span className="gs-kpi-value">
            {extractedPct}% / {inferredPct}%
          </span>
          <span className="gs-kpi-sub">
            {stats.extractedLinks} extracted · {stats.inferredLinks} inferred
          </span>
        </div>

        <div className="gs-kpi-card">
          <span className="gs-kpi-label">Freshness</span>
          <span
            className="gs-kpi-value"
            style={{ color: freshness.isStale ? 'var(--gs-warning)' : 'var(--gs-success)' }}
          >
            {freshness.isStale ? 'Stale' : 'At HEAD'}
          </span>
          <span className="gs-kpi-sub" style={{ fontFamily: 'var(--gs-font-mono)' }}>
            {builtShort} → {headShort}
          </span>
        </div>
      </section>

      <div className="gs-radar-grid">
        <section className="gs-panel-card" aria-label="God Nodes">
          <h2 className="gs-panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Flame size={15} aria-hidden="true" style={{ color: 'var(--gs-warning)' }} />
              God Nodes
            </span>
            <span style={{ fontSize: 11, color: 'var(--gs-muted)', fontWeight: 400 }}>
              Click to trace DAG
            </span>
          </h2>
          <div className="gs-list-stack">
            {gods.map((g) => {
              const pct = Math.round((g.degree / maxGodDegree) * 100);
              return (
                <div key={g.id} className="gs-row-btn gs-row-with-action">
                  <button
                    type="button"
                    className="gs-row-click"
                    onClick={() => onInspectInDag(g.id, 'ego')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, inlineSize: '100%' }}>
                      <span style={{ fontWeight: 600 }}>{g.label}</span>
                      <span style={{ fontFamily: 'var(--gs-font-mono)', fontSize: 11, color: 'var(--gs-muted)' }}>
                        deg {g.degree} · C{g.community}
                      </span>
                    </div>
                    <div className="gs-bar-track">
                      <div className="gs-bar-fill" style={{ inlineSize: `${pct}%` }} />
                    </div>
                    {g.sourceFile && (
                      <span style={{ fontFamily: 'var(--gs-font-mono)', fontSize: 10.5, color: 'var(--gs-muted)' }}>
                        {g.sourceFile}
                        {g.sourceLocation ? `:${g.sourceLocation}` : ''}
                      </span>
                    )}
                  </button>
                  <ChatTransferMenu
                    bridge={bridge}
                    workspaceId={workspaceId}
                    packetRequest={{
                      workspaceId,
                      kind: 'node',
                      nodeId: g.id,
                      language: language || undefined,
                      folder: folder || undefined
                    }}
                    defaultTemplate="refactor"
                    compact
                    onToast={onToast}
                  />
                </div>
              );
            })}
            {gods.length === 0 && (
              <p style={{ margin: 0, color: 'var(--gs-muted)' }}>No god nodes detected.</p>
            )}
          </div>
        </section>

        <section className="gs-panel-card" aria-label="Import Cycles">
          <h2 className="gs-panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <AlertCircle size={15} aria-hidden="true" style={{ color: 'var(--gs-danger)' }} />
              Import Cycles ({cycles.length})
            </span>
          </h2>
          <div className="gs-list-stack">
            {cycles.map((cycle, idx) => (
              <div key={`${cycle.files[0]}-${idx}`} className="gs-row-btn gs-row-with-action">
                <button
                  type="button"
                  className="gs-row-click"
                  onClick={() => onSearchFile(cycle.files[0])}
                >
                  <div className="gs-cycle-chain">
                    {cycle.files.map((file, fIdx) => {
                      const base = file.split('/').pop() ?? file;
                      return (
                        <span key={`${file}-${fIdx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <span className="gs-cycle-chip" title={file}>
                            {base}
                          </span>
                          {fIdx < cycle.files.length - 1 && (
                            <ArrowRight size={11} aria-hidden="true" style={{ color: 'var(--gs-muted)' }} />
                          )}
                        </span>
                      );
                    })}
                  </div>
                </button>
                <ChatTransferMenu
                  bridge={bridge}
                  workspaceId={workspaceId}
                  packetRequest={{
                    workspaceId,
                    kind: 'cycle',
                    cycleFiles: cycle.files,
                    language: language || undefined,
                    folder: folder || undefined
                  }}
                  defaultTemplate="break-cycle"
                  compact
                  onToast={onToast}
                />
              </div>
            ))}
            {cycles.length === 0 && (
              <p style={{ margin: 0, color: 'var(--gs-muted)' }}>No import cycles detected across files.</p>
            )}
          </div>
        </section>

        <section className="gs-panel-card" aria-label="Community Cohesion">
          <h2 className="gs-panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Layers size={15} aria-hidden="true" style={{ color: 'var(--gs-accent)' }} />
              Community Cohesion
            </span>
          </h2>
          <div className="gs-list-stack">
            {communities.slice(0, 14).map((c) => {
              const pct = Math.max(0, Math.min(100, Math.round(c.cohesion * 100)));
              return (
                <div key={c.id} className="gs-row-btn gs-row-with-action">
                  <button
                    type="button"
                    className="gs-row-click"
                    onClick={() => onOpenCommunityInDag(c.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, inlineSize: '100%' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                        <span className="gs-swatch" style={{ background: c.color }} aria-hidden="true" />
                        {c.label}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--gs-muted)' }}>
                        {c.nodeCount} nodes · {c.fileCount} files · {pct}%
                      </span>
                    </div>
                    <div className="gs-bar-track">
                      <div
                        className="gs-bar-fill"
                        style={{ inlineSize: `${pct}%`, background: c.color }}
                      />
                    </div>
                  </button>
                  <ChatTransferMenu
                    bridge={bridge}
                    workspaceId={workspaceId}
                    packetRequest={{
                      workspaceId,
                      kind: 'community',
                      communityId: c.id,
                      language: language || undefined,
                      folder: folder || undefined
                    }}
                    defaultTemplate="explain"
                    compact
                    onToast={onToast}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <section className="gs-panel-card" aria-label="Inferred Surprises">
          <h2 className="gs-panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} aria-hidden="true" style={{ color: 'var(--gs-inferred)' }} />
              Inferred Surprises ({surprises.length})
            </span>
          </h2>
          <div className="gs-list-stack">
            {surprises.map((s, idx) => (
              <div key={`${s.source}-${s.target}-${idx}`} className="gs-row-btn" style={{ cursor: 'default' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontWeight: 600 }}>
                    {s.source} <span style={{ color: 'var(--gs-inferred)' }}>—{s.relation}→</span> {s.target}
                  </span>
                  <span className="gs-tag" style={{ color: 'var(--gs-inferred)' }}>
                    {s.confidence}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 11.5, color: 'var(--gs-muted)' }}>{s.why}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBlockStart: 2 }}>
                  {s.sourceId && (
                    <button
                      type="button"
                      className="gs-mini-btn"
                      onClick={() => onInspectInDag(s.sourceId!, 'ego')}
                    >
                      Trace in DAG
                    </button>
                  )}
                  {s.sourceId && (
                    <button
                      type="button"
                      className="gs-mini-btn"
                      onClick={() => onFocusInMap(s.sourceId!)}
                    >
                      Focus in Map
                    </button>
                  )}
                  <ChatTransferMenu
                    bridge={bridge}
                    workspaceId={workspaceId}
                    packetRequest={{
                      workspaceId,
                      kind: 'surprise',
                      surprise: s,
                      language: language || undefined,
                      folder: folder || undefined
                    }}
                    defaultTemplate="trace"
                    compact
                    onToast={onToast}
                  />
                </div>
              </div>
            ))}
            {surprises.length === 0 && (
              <p style={{ margin: 0, color: 'var(--gs-muted)' }}>No cross-community surprises flagged.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

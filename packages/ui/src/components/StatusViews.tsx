import { AlertTriangle, RefreshCw, Terminal } from 'lucide-react';

interface EmptyGraphViewProps {
  title?: string;
  message: string;
  onRefresh?: () => void;
  onRunScan?: () => void;
  isSyncing?: boolean;
}

export function EmptyGraphView({
  title = 'No Graphify Index Found',
  message,
  onRefresh,
  onRunScan,
  isSyncing = false
}: EmptyGraphViewProps) {
  return (
    <div className="gs-status-center">
      <section className="gs-status-card" aria-label={title}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Terminal size={18} aria-hidden="true" />
          <h2 style={{ margin: 0, fontSize: 15 }}>{title}</h2>
        </div>
        <p style={{ margin: 0, color: 'var(--gs-muted)' }}>{message}</p>
        <div className="gs-code-block">graphify extract . --code-only</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {onRunScan && (
            <button
              type="button"
              className="gs-btn gs-btn--primary"
              onClick={onRunScan}
              disabled={isSyncing}
            >
              <RefreshCw size={13} className={isSyncing ? 'gs-spin' : undefined} aria-hidden="true" />
              <span>{isSyncing ? 'Scanning...' : 'Run Graphify Scan'}</span>
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              className={onRunScan ? 'gs-btn' : 'gs-btn gs-btn--primary'}
              onClick={onRefresh}
              disabled={isSyncing}
            >
              <RefreshCw size={13} aria-hidden="true" />
              <span>Retry Load</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export function LoadingView({ label = 'Indexing Graphify knowledge graph...' }: { label?: string }) {
  return (
    <div className="gs-status-center" role="status" aria-live="polite">
      <div className="gs-status-card" style={{ alignItems: 'center', textAlign: 'center' }}>
        <RefreshCw size={20} aria-hidden="true" />
        <p style={{ margin: 0 }}>{label}</p>
      </div>
    </div>
  );
}

export function ErrorBanner({
  error,
  onRetry,
  onDismiss
}: {
  error: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div className="gs-error-banner" role="alert">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minInlineSize: 0 }}>
        <AlertTriangle size={15} aria-hidden="true" />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {error}
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        {onRetry && (
          <button type="button" className="gs-mini-btn" onClick={onRetry}>
            Retry
          </button>
        )}
        {onDismiss && (
          <button type="button" className="gs-mini-btn" onClick={onDismiss}>
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}

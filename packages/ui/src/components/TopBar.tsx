import { useEffect, useRef, useState } from 'react';
import type {
  GraphSummary,
  HostCapabilities,
  SearchHit,
  WorkspaceInfo
} from '@graphify-studio/protocol';
import {
  Activity,
  Download,
  GitBranch,
  Network,
  Play,
  RefreshCw,
  Search,
  Waypoints,
  X
} from 'lucide-react';

export type ActiveLens = 'map' | 'dag' | 'radar';

interface TopBarProps {
  workspaces: WorkspaceInfo[];
  activeWorkspaceId: string;
  onSelectWorkspace: (workspaceId: string) => void;
  capabilities: HostCapabilities;
  summary: GraphSummary | null;
  activeLens: ActiveLens;
  onChangeLens: (lens: ActiveLens) => void;
  onRefresh: () => void;
  onSync: (mode: 'update' | 'extract') => void;
  onExport?: () => void;
  exportLabel: string;
  canExport: boolean;
  onSearchQuery: (query: string) => Promise<SearchHit[]>;
  onSelectSearchHit: (hit: SearchHit) => void;
  activeLanguage: string | null;
  activeFolder: string | null;
  onChangeLanguage: (lang: string | null) => void;
  onChangeFolder: (folder: string | null) => void;
  isRefreshing: boolean;
  isSyncing: boolean;
  isCompact: boolean;
}

export function TopBar({
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  capabilities,
  summary,
  activeLens,
  onChangeLens,
  onRefresh,
  onSync,
  onExport,
  exportLabel,
  canExport,
  onSearchQuery,
  onSelectSearchHit,
  activeLanguage,
  activeFolder,
  onChangeLanguage,
  onChangeFolder,
  isRefreshing,
  isSyncing,
  isCompact
}: TopBarProps) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [openDropdown, setOpenDropdown] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key !== '/' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      ev.preventDefault();
      inputRef.current?.focus();
      setOpenDropdown(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onPointerDown = (ev: MouseEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        setOpenDropdown(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const trimmed = query.trim();
    if (!openDropdown && !trimmed) {
      setHits([]);
      return;
    }
    const timer = setTimeout(() => {
      void onSearchQuery(trimmed)
        .then((res) => {
          if (!cancelled) {
            setHits(res);
            setActiveIndex(0);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setHits([]);
          }
        });
    }, 90);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, openDropdown, onSearchQuery]);

  const handleChooseHit = (hit: SearchHit): void => {
    setOpenDropdown(false);
    setQuery(hit.label);
    onSelectSearchHit(hit);
  };

  const isStale = Boolean(summary?.loaded && summary.freshness.isStale);
  const activeIsListed = workspaces.some((ws) => ws.id === activeWorkspaceId);
  const unlistedActive =
    summary && activeWorkspaceId && !activeIsListed
      ? { value: activeWorkspaceId, label: summary.workspaceName }
      : null;

  return (
    <header className={`gs-topbar${isCompact ? ' gs-topbar--compact' : ''}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minInlineSize: 0 }}>
        <div className="gs-brand">
          <span className="gs-brand-dot" aria-hidden="true" />
          <span>Graphify Studio</span>
        </div>

        {capabilities.workspaceSwitch && workspaces.length > 0 && (
          <select
            aria-label="Workspace"
            className="gs-select"
            value={activeWorkspaceId}
            onChange={(e) => onSelectWorkspace(e.target.value)}
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
                {ws.hasGraph ? '' : ' (no graph)'}
              </option>
            ))}
            {unlistedActive && (
              <option value={unlistedActive.value}>{unlistedActive.label}</option>
            )}
          </select>
        )}
      </div>

      <nav className="gs-nav-tabs" aria-label="Graph lenses" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeLens === 'map'}
          className="gs-tab"
          onClick={() => onChangeLens('map')}
        >
          <Network size={13} aria-hidden="true" />
          <span>{isCompact ? 'Map' : 'Community Map'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeLens === 'dag'}
          className="gs-tab"
          onClick={() => onChangeLens('dag')}
        >
          <Waypoints size={13} aria-hidden="true" />
          <span>{isCompact ? 'DAG' : 'Call Flow & Blast'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeLens === 'radar'}
          className="gs-tab"
          onClick={() => onChangeLens('radar')}
        >
          <Activity size={13} aria-hidden="true" />
          <span>{isCompact ? 'Radar' : 'Risk Radar'}</span>
        </button>
      </nav>

      <div className="gs-search-wrap" ref={wrapRef}>
        <div className="gs-search-input-box">
          <Search size={13} aria-hidden="true" style={{ color: 'var(--gs-muted)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="search"
            aria-label="Search symbols or files"
            placeholder="Search symbols, files..."
            value={query}
            onFocus={() => setOpenDropdown(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpenDropdown(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setOpenDropdown(false);
                inputRef.current?.blur();
              } else if (e.key === 'ArrowDown' && hits.length > 0) {
                e.preventDefault();
                setActiveIndex((prev) => (prev + 1) % hits.length);
              } else if (e.key === 'ArrowUp' && hits.length > 0) {
                e.preventDefault();
                setActiveIndex((prev) => (prev - 1 + hits.length) % hits.length);
              } else if (e.key === 'Enter' && hits[activeIndex]) {
                e.preventDefault();
                handleChooseHit(hits[activeIndex]);
              }
            }}
          />
          <kbd className="gs-kbd">/</kbd>
        </div>

        {openDropdown && hits.length > 0 && (
          <div className="gs-search-dropdown" role="listbox" aria-label="Search results">
            {hits.map((hit, idx) => (
              <button
                key={hit.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                data-active={idx === activeIndex ? 'true' : 'false'}
                className="gs-search-hit"
                onClick={() => handleChooseHit(hit)}
              >
                <span className="gs-search-hit-top">
                  <span>{hit.label}</span>
                  <span style={{ fontSize: 10.5, color: 'var(--gs-muted)' }}>
                    C{hit.community} · deg {hit.degree}
                  </span>
                </span>
                <span className="gs-search-hit-sub">
                  {hit.sourceFile ?? hit.fileType}
                  {hit.sourceLocation ? `:${hit.sourceLocation}` : ''}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="gs-topbar-actions">
        {summary?.loaded && (
          <span
            className={`gs-badge ${isStale ? 'gs-badge--stale' : 'gs-badge--fresh'}`}
            title={
              summary.freshness.builtAtCommit
                ? `Graph built at ${summary.freshness.builtAtCommit.slice(0, 8)} (HEAD: ${summary.freshness.headCommit?.slice(0, 8) ?? 'unknown'})`
                : 'Commit freshness unknown'
            }
          >
            <GitBranch size={11} aria-hidden="true" />
            <span>{isStale ? 'Stale' : 'HEAD'}</span>
          </span>
        )}

        <button
          type="button"
          className="gs-btn"
          onClick={() => onSync('update')}
          disabled={isSyncing || isRefreshing}
          title="Update graph index (runs graphify update ., or extract if missing)"
          aria-label="Sync graphify"
        >
          <RefreshCw size={13} className={isSyncing ? 'gs-spin' : undefined} aria-hidden="true" />
          <span>{isSyncing ? 'Syncing...' : 'Sync'}</span>
        </button>

        <button
          type="button"
          className="gs-btn"
          onClick={() => onSync('extract')}
          disabled={isSyncing || isRefreshing}
          title="Run full code-only rescan (graphify extract . --code-only)"
          aria-label="Full scan"
        >
          <Play size={12} aria-hidden="true" />
          {!isCompact && <span>Scan</span>}
        </button>

        <button
          type="button"
          className="gs-btn"
          onClick={onRefresh}
          disabled={isRefreshing || isSyncing}
          title="Reload graph.json from disk"
          aria-label="Refresh graph"
        >
          <RefreshCw size={13} aria-hidden="true" />
          {!isCompact && <span>{isRefreshing ? 'Loading...' : 'Reload'}</span>}
        </button>

        {onExport && (
          <button
            type="button"
            className="gs-btn"
            onClick={onExport}
            disabled={!canExport}
            aria-label={`Export ${exportLabel}`}
          >
            <Download size={13} aria-hidden="true" />
            <span>{exportLabel}</span>
          </button>
        )}
      </div>

      {summary?.loaded &&
        ((summary.availableLanguages?.length ?? 0) > 1 ||
          (summary.availableFolders?.length ?? 0) > 1) && (
          <div className="gs-filter-bar" role="region" aria-label="Language and folder filters">
            {(summary.availableLanguages?.length ?? 0) > 1 && (
              <div className="gs-chip-scroll" role="group" aria-label="Language filter">
                <button
                  type="button"
                  className="gs-chip"
                  aria-pressed={!activeLanguage}
                  onClick={() => onChangeLanguage(null)}
                >
                  All Langs
                </button>
                {summary.availableLanguages?.slice(0, 6).map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    className="gs-chip"
                    aria-pressed={activeLanguage === lang.id}
                    onClick={() => onChangeLanguage(activeLanguage === lang.id ? null : lang.id)}
                  >
                    <span>{lang.label}</span>
                    <span style={{ opacity: 0.7 }}>({lang.count.toLocaleString()})</span>
                  </button>
                ))}
              </div>
            )}

            {(summary.availableFolders?.length ?? 0) > 1 && (
              <select
                aria-label="Folder filter"
                className="gs-select"
                value={activeFolder ?? ''}
                onChange={(e) => onChangeFolder(e.target.value || null)}
              >
                <option value="">All folders</option>
                {summary.availableFolders?.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.label} ({folder.count.toLocaleString()})
                  </option>
                ))}
              </select>
            )}

            {(activeLanguage || activeFolder) && (
              <button
                type="button"
                className="gs-chip"
                onClick={() => {
                  onChangeLanguage(null);
                  onChangeFolder(null);
                }}
              >
                <X size={11} aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        )}
    </header>
  );
}

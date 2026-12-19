import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  GraphSummary,
  HostBridge,
  NodeDetail,
  SearchHit,
  SubgraphMode,
  WorkspaceInfo
} from '@graphify-studio/protocol';
import { detectHostBridge } from './bridge/index.js';
import { FlowDagLens } from './components/FlowDagLens.js';
import { InspectorDrawer } from './components/InspectorDrawer.js';
import { PinBasketBar, type PinnedNodeItem } from './components/PinBasketBar.js';
import { RadarLens } from './components/RadarLens.js';
import { SigmaMapLens } from './components/SigmaMapLens.js';
import { EmptyGraphView, ErrorBanner, LoadingView } from './components/StatusViews.js';
import { TopBar, type ActiveLens } from './components/TopBar.js';
import { applyThemeMode, detectInitialTheme } from './utils/theme.js';
import { selectInitialWorkspaceId } from './utils/workspace.js';

interface AppProps {
  bridge?: HostBridge;
}

export function App({ bridge: providedBridge }: AppProps) {
  const bridge = useMemo(() => providedBridge ?? detectHostBridge(), [providedBridge]);
  const shellRef = useRef<HTMLDivElement>(null);
  const exportFnRef = useRef<(() => Promise<void>) | null>(null);
  const editorDocumentRef = useRef<string | null>(null);

  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const activeWorkspaceIdRef = useRef<string>('');
  activeWorkspaceIdRef.current = activeWorkspaceId;
  const [summary, setSummary] = useState<GraphSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeLanguage, setActiveLanguage] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const activeLanguageRef = useRef<string | null>(null);
  const activeFolderRef = useRef<string | null>(null);
  activeLanguageRef.current = activeLanguage;
  activeFolderRef.current = activeFolder;
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [activeLens, setActiveLens] = useState<ActiveLens>('map');
  const [dagMode, setDagMode] = useState<SubgraphMode>('ego');
  const [dagFocusNodeId, setDagFocusNodeId] = useState<string | null>(null);
  const [dagTargetNodeId, setDagTargetNodeId] = useState<string | null>(null);
  const [dagCommunityId, setDagCommunityId] = useState<string | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeDetail, setNodeDetail] = useState<NodeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [pinnedNodes, setPinnedNodes] = useState<PinnedNodeItem[]>([]);
  const [focusSignal, setFocusSignal] = useState<{ id: string; seq: number } | null>(null);
  const [focusCommunitySignal, setFocusCommunitySignal] = useState<{ id: string | null; seq: number } | null>(null);
  const [canExport, setCanExport] = useState(false);
  const [isCompact, setIsCompact] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 520 : false
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  const pinnedIds = useMemo(() => new Set(pinnedNodes.map((n) => n.id)), [pinnedNodes]);

  const togglePinNode = useCallback((id: string, label: string) => {
    setPinnedNodes((prev) =>
      prev.some((item) => item.id === id)
        ? prev.filter((item) => item.id !== id)
        : [...prev, { id, label }]
    );
  }, []);

  const removePinnedNode = useCallback((id: string) => {
    setPinnedNodes((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearPinnedNodes = useCallback(() => {
    setPinnedNodes([]);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Apply initial theme and watch container width for compact mode (< 520px)
  useEffect(() => {
    applyThemeMode(detectInitialTheme());
    const el = shellRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      const onResize = () => setIsCompact(window.innerWidth < 520);
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? window.innerWidth;
      setIsCompact(width < 520);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const loadWorkspaceGraph = useCallback(
    async (
      workspaceId?: string,
      rawGraphText?: string | null,
      filterOverride?: { language: string | null; folder: string | null }
    ) => {
      const supplied =
        typeof rawGraphText === 'string' && rawGraphText.length > 0 ? rawGraphText : null;
      if (supplied) editorDocumentRef.current = supplied;
      const editorText = supplied ?? editorDocumentRef.current;
      if (bridge.surface === 'editor' && !editorText) {
        setLoading(false);
        setIsRefreshing(false);
        return;
      }
      setIsRefreshing(true);
      setErrorBanner(null);
      const lang = filterOverride ? filterOverride.language : activeLanguageRef.current;
      const fld = filterOverride ? filterOverride.folder : activeFolderRef.current;
      try {
        const nextSummary = await bridge.request('graph.summary', {
          workspaceId: workspaceId || undefined,
          rawGraphText: bridge.surface === 'editor' ? editorText ?? undefined : rawGraphText ?? undefined,
          language: lang || undefined,
          folder: fld || undefined
        });
        setSummary(nextSummary);
        setActiveWorkspaceId(nextSummary.workspaceId);
        if (!nextSummary.loaded && nextSummary.error) {
          setErrorBanner(nextSummary.error);
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Failed to load graph summary');
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [bridge]
  );

  // Initial bootstrap: workspaces + editor document handshake
  useEffect(() => {
    let cancelled = false;
    const bootstrap = async (): Promise<void> => {
      try {
        const [wsList, rawDocText] = await Promise.all([
          bridge.request('workspaces.list', {}).catch(() => [] as WorkspaceInfo[]),
          bridge.surface === 'editor' && bridge.getInitialDocument
            ? bridge.getInitialDocument().catch(() => null)
            : Promise.resolve(null)
        ]);
        if (cancelled) return;
        setWorkspaces(wsList);
        const preferredWs = bridge.surface === 'editor' ? selectInitialWorkspaceId(wsList) : undefined;
        await loadWorkspaceGraph(preferredWs, rawDocText);
      } catch (err) {
        if (!cancelled) {
          setErrorBanner(err instanceof Error ? err.message : 'Initialization error');
          setLoading(false);
        }
      }
    };
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [bridge, loadWorkspaceGraph]);

  // Host events subscription
  useEffect(() => {
    return bridge.onEvent((event) => {
      if (event.type === 'theme.changed') {
        applyThemeMode(event.mode);
      } else if (event.type === 'graph.updated') {
        const switchedWorkspace = event.workspaceId !== activeWorkspaceIdRef.current;
        if (switchedWorkspace) {
          setSelectedNodeId(null);
          setNodeDetail(null);
          setDagFocusNodeId(null);
          setDagTargetNodeId(null);
          setDagCommunityId(null);
          setActiveLanguage(null);
          setActiveFolder(null);
          setPinnedNodes([]);
          void bridge
            .request('workspaces.list', {})
            .then((wsList) => setWorkspaces(wsList))
            .catch(() => {
              // Keep existing workspace list if refresh fails
            });
        }
        if (event.summary && !activeLanguageRef.current && !activeFolderRef.current) {
          setSummary(event.summary);
          setActiveWorkspaceId(event.workspaceId);
          setErrorBanner(event.summary.loaded ? null : event.summary.error ?? null);
        } else {
          void loadWorkspaceGraph(
            event.workspaceId,
            null,
            switchedWorkspace ? { language: null, folder: null } : undefined
          );
        }
      } else if (event.type === 'cursor.focus' && event.matchedNodeId) {
        setSelectedNodeId(event.matchedNodeId);
        setDagFocusNodeId(event.matchedNodeId);
      } else if (event.type === 'graph.navigate') {
        const nav = event.payload;
        const nextLang = nav.language !== undefined ? nav.language : activeLanguageRef.current;
        const nextFolder = nav.folder !== undefined ? nav.folder : activeFolderRef.current;
        const filterChanged =
          (nav.language !== undefined && nav.language !== activeLanguageRef.current) ||
          (nav.folder !== undefined && nav.folder !== activeFolderRef.current);

        if (nav.language !== undefined) setActiveLanguage(nav.language);
        if (nav.folder !== undefined) setActiveFolder(nav.folder);

        if (nav.lens) setActiveLens(nav.lens);
        if (nav.dagMode) setDagMode(nav.dagMode);
        if (nav.communityId !== undefined) {
          setDagCommunityId(nav.communityId || null);
          setFocusCommunitySignal((prev) => ({
            id: nav.communityId || null,
            seq: (prev?.seq ?? 0) + 1
          }));
        }
        if (nav.targetNodeId !== undefined) setDagTargetNodeId(nav.targetNodeId || null);

        if (nav.nodeId) {
          setSelectedNodeId(nav.nodeId);
          setDagFocusNodeId(nav.nodeId);
          setFocusSignal((prev) => ({ id: nav.nodeId!, seq: (prev?.seq ?? 0) + 1 }));
        }

        if (nav.workspaceId && nav.workspaceId !== activeWorkspaceIdRef.current) {
          setPinnedNodes([]);
          if (nav.targetNodeId === undefined) setDagTargetNodeId(null);
          if (!nav.nodeId) {
            setSelectedNodeId(null);
            setNodeDetail(null);
            setDagFocusNodeId(null);
          }
          void loadWorkspaceGraph(nav.workspaceId, null, {
            language: nextLang,
            folder: nextFolder
          });
        } else if (filterChanged) {
          void loadWorkspaceGraph(activeWorkspaceIdRef.current || undefined, null, {
            language: nextLang,
            folder: nextFolder
          });
        }

        showToast(nav.note || 'Focused from chat');
      }
    });
  }, [bridge, loadWorkspaceGraph, showToast]);

  // Load NodeDetail whenever selectedNodeId changes
  useEffect(() => {
    if (!selectedNodeId) {
      setNodeDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    void bridge
      .request('graph.nodeDetail', {
        workspaceId: activeWorkspaceId || undefined,
        id: selectedNodeId
      })
      .then((detail) => {
        if (!cancelled) setNodeDetail(detail);
      })
      .catch(() => {
        if (!cancelled) setNodeDetail(null);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bridge, activeWorkspaceId, selectedNodeId]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setErrorBanner(null);
    try {
      await bridge.request('graph.reload', {
        workspaceId: activeWorkspaceId || undefined
      });
      await loadWorkspaceGraph(activeWorkspaceId || undefined);
      showToast('Graph reloaded');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to reload graph');
      setIsRefreshing(false);
    }
  }, [bridge, activeWorkspaceId, loadWorkspaceGraph, showToast]);

  const handleSync = useCallback(
    async (mode: 'update' | 'extract') => {
      setIsSyncing(true);
      setErrorBanner(null);
      try {
        const res = await bridge.request('graph.sync', {
          workspaceId: activeWorkspaceId || undefined,
          mode
        });
        if (!res.ok) {
          const msg = res.error ?? `graphify ${mode} failed`;
          setErrorBanner(msg);
          showToast(msg);
          return;
        }
        await loadWorkspaceGraph(activeWorkspaceId || undefined);
        void bridge
          .request('workspaces.list', {})
          .then((wsList) => setWorkspaces(wsList))
          .catch(() => {});
        const count = res.summary?.stats.nodes;
        const sec = (res.durationMs / 1000).toFixed(1);
        showToast(
          `Synced via ${res.command} (${sec}s${typeof count === 'number' ? `, ${count.toLocaleString()} nodes` : ''})`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to run graphify sync';
        setErrorBanner(msg);
        showToast(msg);
      } finally {
        setIsSyncing(false);
      }
    },
    [bridge, activeWorkspaceId, loadWorkspaceGraph, showToast]
  );

  const handleSelectWorkspace = useCallback(
    (wsId: string) => {
      setSelectedNodeId(null);
      setDagFocusNodeId(null);
      setDagTargetNodeId(null);
      setDagCommunityId(null);
      setActiveLanguage(null);
      setActiveFolder(null);
      setPinnedNodes([]);
      void loadWorkspaceGraph(wsId, null, { language: null, folder: null });
    },
    [loadWorkspaceGraph]
  );

  const handleChangeLanguage = useCallback(
    (lang: string | null) => {
      setSelectedNodeId(null);
      setDagFocusNodeId(null);
      setDagCommunityId(null);
      setActiveLanguage(lang);
      void loadWorkspaceGraph(activeWorkspaceId || undefined, null, {
        language: lang,
        folder: activeFolderRef.current
      });
    },
    [activeWorkspaceId, loadWorkspaceGraph]
  );

  const handleChangeFolder = useCallback(
    (fld: string | null) => {
      setSelectedNodeId(null);
      setDagFocusNodeId(null);
      setDagCommunityId(null);
      setActiveFolder(fld);
      void loadWorkspaceGraph(activeWorkspaceId || undefined, null, {
        language: activeLanguageRef.current,
        folder: fld
      });
    },
    [activeWorkspaceId, loadWorkspaceGraph]
  );

  const handleSearchQuery = useCallback(
    async (query: string): Promise<SearchHit[]> => {
      const res = await bridge.request('graph.search', {
        workspaceId: activeWorkspaceId || undefined,
        query,
        language: activeLanguage || undefined,
        folder: activeFolder || undefined,
        limit: 18
      });
      return res.hits;
    },
    [bridge, activeWorkspaceId, activeLanguage, activeFolder]
  );

  const handleSelectSearchHit = useCallback((hit: SearchHit) => {
    setSelectedNodeId(hit.id);
    setDagFocusNodeId(hit.id);
    setFocusSignal((prev) => ({ id: hit.id, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleOpenEditor = useCallback(
    async (sourceFile: string, line?: number) => {
      try {
        const res = await bridge.request('editor.open', {
          workspaceId: activeWorkspaceId || undefined,
          sourceFile,
          line
        });
        if (!bridge.capabilities.lineJump) {
          showToast(
            res.note ??
              `Opened ${sourceFile}${line ? ` (line ${line} copied — exact line jump unavailable in ${bridge.hostKind})` : ''}`
          );
        } else if (res.note) {
          showToast(res.note);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to open file in editor');
      }
    },
    [bridge, activeWorkspaceId, showToast]
  );

  const handleRegisterExport = useCallback((fn: (() => Promise<void>) | null) => {
    exportFnRef.current = fn;
    setCanExport(Boolean(fn));
  }, []);

  const handleTriggerExport = useCallback(() => {
    if (exportFnRef.current) {
      void exportFnRef.current();
    }
  }, []);

  const openInDag = useCallback((nodeId: string, mode: SubgraphMode = 'ego') => {
    setDagFocusNodeId(nodeId);
    setDagMode(mode);
    setActiveLens('dag');
  }, []);

  const focusInMap = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setActiveLens('map');
    setFocusSignal((prev) => ({ id: nodeId, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const exportLabel = activeLens === 'map' ? 'PNG' : activeLens === 'dag' ? 'SVG' : 'Export';

  return (
    <div ref={shellRef} className="gs-shell">
      <TopBar
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        onSelectWorkspace={handleSelectWorkspace}
        capabilities={bridge.capabilities}
        summary={summary}
        activeLens={activeLens}
        onChangeLens={setActiveLens}
        onRefresh={() => void handleRefresh()}
        onSync={(mode) => void handleSync(mode)}
        onExport={activeLens === 'radar' ? undefined : handleTriggerExport}
        exportLabel={exportLabel}
        canExport={canExport}
        onSearchQuery={handleSearchQuery}
        onSelectSearchHit={handleSelectSearchHit}
        activeLanguage={activeLanguage}
        activeFolder={activeFolder}
        onChangeLanguage={handleChangeLanguage}
        onChangeFolder={handleChangeFolder}
        isRefreshing={isRefreshing}
        isSyncing={isSyncing}
        isCompact={isCompact}
      />

      {errorBanner && (
        <ErrorBanner
          error={errorBanner}
          onRetry={() => void handleRefresh()}
          onDismiss={() => setErrorBanner(null)}
        />
      )}

      <main className="gs-main">
        {loading ? (
          <LoadingView />
        ) : !summary || !summary.loaded ? (
          <EmptyGraphView
            message={
              summary?.error ??
              'No graphify-out/graph.json found for this workspace. Generate one using:'
            }
            onRefresh={() => void handleRefresh()}
            onRunScan={() => void handleSync('extract')}
            isSyncing={isSyncing}
          />
        ) : (
          <>
            {activeLens === 'map' && (
              <SigmaMapLens
                bridge={bridge}
                workspaceId={summary.workspaceId}
                summary={summary}
                language={activeLanguage}
                folder={activeFolder}
                selectedNodeId={selectedNodeId}
                selectedNodeLabel={nodeDetail?.id === selectedNodeId ? nodeDetail?.label : null}
                isSelectedPinned={selectedNodeId ? pinnedIds.has(selectedNodeId) : false}
                focusNodeSignal={focusSignal}
                focusCommunitySignal={focusCommunitySignal}
                onSelectNode={setSelectedNodeId}
                onOpenInDag={(nodeId) => openInDag(nodeId, 'ego')}
                onTogglePin={togglePinNode}
                onRegisterExport={handleRegisterExport}
                onToast={showToast}
              />
            )}

            {activeLens === 'dag' && (
              <FlowDagLens
                bridge={bridge}
                workspaceId={summary.workspaceId}
                summary={summary}
                language={activeLanguage}
                folder={activeFolder}
                mode={dagMode}
                onChangeMode={setDagMode}
                focusNodeId={dagFocusNodeId}
                onChangeFocusNode={setDagFocusNodeId}
                externalTargetNodeId={dagTargetNodeId}
                communityId={dagCommunityId}
                onChangeCommunityId={setDagCommunityId}
                pinnedIds={pinnedIds}
                onTogglePin={togglePinNode}
                onSelectNode={setSelectedNodeId}
                onOpenEditor={(file, line) => void handleOpenEditor(file, line)}
                onRegisterExport={handleRegisterExport}
                onToast={showToast}
              />
            )}

            {activeLens === 'radar' && (
              <RadarLens
                bridge={bridge}
                workspaceId={summary.workspaceId}
                summary={summary}
                language={activeLanguage}
                folder={activeFolder}
                onInspectInDag={(nodeId, mode) => openInDag(nodeId, mode ?? 'ego')}
                onOpenCommunityInDag={(cid) => {
                  setDagCommunityId(cid);
                  setDagMode('community');
                  setActiveLens('dag');
                }}
                onFocusInMap={focusInMap}
                onSearchFile={(filePath) => {
                  void handleSearchQuery(filePath).then((hits) => {
                    if (hits[0]) {
                      openInDag(hits[0].id, 'ego');
                    } else {
                      showToast(`No symbol indexed for ${filePath}`);
                    }
                  });
                }}
                onToast={showToast}
              />
            )}

            <InspectorDrawer
              bridge={bridge}
              workspaceId={summary.workspaceId}
              language={activeLanguage}
              folder={activeFolder}
              detail={nodeDetail}
              loading={detailLoading}
              capabilities={bridge.capabilities}
              isPinned={nodeDetail ? pinnedIds.has(nodeDetail.id) : false}
              onTogglePin={togglePinNode}
              onClose={() => setSelectedNodeId(null)}
              onOpenEditor={(file, line) => void handleOpenEditor(file, line)}
              onBlastRadius={(nodeId) => openInDag(nodeId, 'blast')}
              onFocusInMap={focusInMap}
              onSelectNeighbor={(id) => {
                setSelectedNodeId(id);
                setDagFocusNodeId(id);
              }}
              onToast={showToast}
            />

            <PinBasketBar
              bridge={bridge}
              workspaceId={summary.workspaceId}
              pinnedNodes={pinnedNodes}
              language={activeLanguage}
              folder={activeFolder}
              onRemove={removePinnedNode}
              onClear={clearPinnedNodes}
              onSelectNode={(id) => {
                setSelectedNodeId(id);
                setDagFocusNodeId(id);
                setFocusSignal((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }));
              }}
              onToast={showToast}
            />
          </>
        )}
      </main>

      {toast && (
        <div className="gs-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

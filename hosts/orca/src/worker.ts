import fs from 'node:fs';
import path from 'node:path';
import type { OrcaWorkerApi } from 'orca/worker';
import type {
  AgentLaunchRequest,
  AgentLaunchResult,
  ChatSendRequest,
  ChatSendResult,
  ChatTarget,
  ContextPacketRequest,
  EditorOpenRequest,
  EditorOpenResult,
  GraphNavigatePayload,
  GraphSummary,
  GraphSyncMode,
  GraphSyncResult,
  GraphifyRpcMap,
  SearchRequest,
  SubgraphRequest,
  WorkspaceInfo
} from '@graphify-studio/protocol';
import {
  GraphIndex,
  NAV_BRIDGE_FILE,
  buildContextPacket,
  readNavSignal,
  createWslDistroLister,
  parseWorkspaceIdPath,
  resolveGraphFilePath,
  resolveSafeWorkspaceFile,
  resolveWorkspaceFsPath,
  resolveWorkspaceIdFsPath,
  cliChatTargets,
  missingGraphError,
  orcaCliJson,
  orcaWslEnvironment,
  sendCliChat,
  wslDistroOf,
  runGraphifyInWsl,
  runGraphifySync,
  sanitizeNavPayload,
  type CliAgent,
  type CliTerminal,
  type OrcaCliScope,
  type WorkspaceIdFsProbe,
  type WslDistroEntry
} from '@graphify-studio/core';

declare module 'orca' {
  interface PluginRequests {
    'workspaces.list': GraphifyRpcMap['workspaces.list'];
    'graph.summary': GraphifyRpcMap['graph.summary'];
    'graph.macroPage': GraphifyRpcMap['graph.macroPage'];
    'graph.subgraph': GraphifyRpcMap['graph.subgraph'];
    'graph.nodeDetail': GraphifyRpcMap['graph.nodeDetail'];
    'graph.search': GraphifyRpcMap['graph.search'];
    'graph.reload': GraphifyRpcMap['graph.reload'];
    'graph.sync': GraphifyRpcMap['graph.sync'];
    'context.build': GraphifyRpcMap['context.build'];
    'chat.targets': GraphifyRpcMap['chat.targets'];
    'chat.send': GraphifyRpcMap['chat.send'];
    'agent.launch': GraphifyRpcMap['agent.launch'];
    'graph.navigate': GraphifyRpcMap['graph.navigate'];
    'editor.open': GraphifyRpcMap['editor.open'];
  }
  interface PluginPanelEvents {
    'graph.updated': {
      type: 'graph.updated';
      workspaceId: string;
    };
    'graph.navigate': { type: 'graph.navigate'; payload: GraphNavigatePayload };
  }
}

const DEFAULT_GRAPH_PATH = 'graphify-out/graph.json';
const NO_WORKSPACE_ERROR = 'No workspace is open';
const NO_WORKSPACE_SCAN_ERROR = 'No workspace is open to scan.';
const UNLISTED_RUNTIME_ERROR =
  'The focused workspace is open in a remote runtime (WSL or SSH) that this worker cannot reach.';
/** Sentinel `missingWorkspaceIndex` stores when nothing is open. Callers must treat it as no id. */
const NO_WORKSPACE_ID = 'none';
const WATCH_DEBOUNCE_MS = 300;
const LAUNCHABLE_AGENTS = new Set([
  'claude',
  'cursor',
  'antigravity',
  'codex',
  'copilot',
  'opencode',
  'pi'
]);

interface WorkspaceContextShape {
  workspaceId?: string;
  branch: string;
  displayName: string;
}

interface ListedWorkspace {
  id: string;
  name: string;
  displayLabel: string;
  project?: string | null;
  projectId?: string | null;
  projectPath?: string | null;
  projectHostId: string | null;
  path: string;
  hostId: string | null;
  branch: string | null;
  /** Recovered from a focused `<repoId>::<path>` id that workspace.list omits. */
  idDerived?: boolean;
  /** Directory the worker can read for an id-derived workspace. */
  resolvedFsPath?: string | null;
  /** Whether an id-derived workspace already has its graph file. */
  derivedHasGraph?: boolean;
}

interface WslProbeForTests {
  platform?: NodeJS.Platform;
  /** Used as given. Not cached by the worker. */
  listDistros?: () => string[];
  readdir?: (root: string) => Promise<Array<{ name: string; isFile(): boolean }>>;
  distroRoot?: (distro: string, root: string) => string;
  timeoutMs?: number;
}

let wslProbeForTests: WslProbeForTests | null = null;
/** One lister for the current readdir seam, kept until the next probe change. */
let wslListerForTests: (() => Promise<WslDistroEntry[]>) | null = null;

/** Test seam for the win32 WSL distro probe. Production leaves this unset. */
export function __setWslProbeForTests(probe: WslProbeForTests | null): void {
  wslProbeForTests = probe;
  wslListerForTests = probe?.readdir
    ? createWslDistroLister({ readdir: probe.readdir, timeoutMs: probe.timeoutMs })
    : null;
}

interface WorkspaceListing {
  workspaces: ListedWorkspace[];
  focused: ListedWorkspace | null;
  context: WorkspaceContextShape | null;
  /** hostId from project.list, keyed by repo id. A missing or empty value is no host info. */
  projectHostByRepoId: Map<string, string | null>;
}

interface CacheEntry {
  index: GraphIndex;
  source: 'disk' | 'document';
  workspacePath: string | null;
  graphDir: string | null;
  relativeGraphPath: string;
}

const cache = new Map<string, CacheEntry>();
const watchers: fs.FSWatcher[] = [];
const watchedDirs = new Set<string>();
const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
let generation = 0;
let activeOrca: OrcaWorkerApi | null = null;
let lastFocusedWorkspaceId: string | null = null;
/** True when `lastFocusedWorkspaceId` was stored for a focus workspace.list did not return. */
let lastFocusUnlisted = false;
let lastNavTs = 0;

function toJsonSafe<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : null) as T;
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => toJsonSafe(item)) as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (v !== undefined) {
      out[k] = toJsonSafe(v);
    }
  }
  return out as T;
}

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  cleanup();
  activeOrca = orca;
  const token = generation;

  orca.panels.handle('workspaces.list', async () => toJsonSafe(await listWorkspaceInfos(orca)));
  orca.panels.handle('graph.summary', async (input) => toJsonSafe(await summarize(orca, input ?? {})));
  orca.panels.handle('graph.macroPage', async (input) => {
    const index = await resolveIndex(orca, input?.workspaceId);
    return toJsonSafe(index.getMacroPage(input ?? {}));
  });
  orca.panels.handle('graph.subgraph', async (input) => {
    const request = (input ?? { mode: 'ego' }) as SubgraphRequest;
    const index = await resolveIndex(orca, request.workspaceId);
    return toJsonSafe(index.getSubgraph(request));
  });
  orca.panels.handle('graph.nodeDetail', async (input) => {
    const id = input && typeof input.id === 'string' ? input.id : '';
    const index = await resolveIndex(orca, input?.workspaceId);
    return toJsonSafe(index.getNodeDetail(id));
  });
  orca.panels.handle('graph.search', async (input) => {
    const request = (input ?? { query: '' }) as SearchRequest;
    const index = await resolveIndex(orca, request.workspaceId);
    return toJsonSafe(index.search(request));
  });
  orca.panels.handle('graph.reload', async (input) => toJsonSafe(await reloadWorkspace(orca, input?.workspaceId)));
  orca.panels.handle('graph.sync', async (input) => toJsonSafe(await syncGraph(orca, input ?? {})));
  orca.panels.handle('editor.open', async (input) => toJsonSafe(await openEditor(orca, input)));
  orca.panels.handle('context.build', async (input) => {
    const request = (input ?? { kind: 'node' }) as ContextPacketRequest;
    const index = await resolveIndex(orca, request.workspaceId);
    return toJsonSafe(buildContextPacket(index, request));
  });
  orca.panels.handle('chat.targets', async (input) => toJsonSafe(await listChatTargets(orca, input?.workspaceId)));
  orca.panels.handle('chat.send', async (input) => toJsonSafe(await sendChat(orca, input)));
  orca.panels.handle('agent.launch', async (input) => toJsonSafe(await launchAgent(orca, input)));
  orca.panels.handle('graph.navigate', async (input) => toJsonSafe(postNavigate(orca, input)));

  orca.commands.register('graphify.open', async () => {
    orca.log('graphify.open');
    const summary = await reloadFocused(orca);
    return { opened: true, workspaceId: summary?.workspaceId ?? null };
  });

  orca.commands.register('graphify.refresh', async () => {
    orca.log('graphify.refresh');
    return reloadFocused(orca);
  });

  orca.commands.register('graphify.focus', async (args) => {
    const record = args && typeof args === 'object' ? (args as Record<string, unknown>) : {};
    const lens = record.lens === 'map' || record.lens === 'dag' ? record.lens : undefined;
    const node = typeof record.node === 'string' && record.node.length > 0 ? record.node : undefined;
    return postNavigate(orca, {
      workspaceId: lastFocusedWorkspaceId ?? undefined,
      lens,
      nodeId: node
    });
  });

  orca.events.on('workspace.changed', async (payload) => {
    if (generation !== token) return;
    await syncFocusedWorkspace(orca, token, payload?.context ?? null);
  });

  startNavWatch(orca);
  await syncFocusedWorkspace(orca, token, undefined, true);
}

export function deactivate(): void {
  cleanup();
}

function cleanup(): void {
  generation += 1;
  activeOrca = null;
  lastFocusedWorkspaceId = null;
  lastFocusUnlisted = false;
  for (const timer of debounceTimers.values()) clearTimeout(timer);
  debounceTimers.clear();
  for (const watcher of watchers) {
    try {
      watcher.close();
    } catch {
      // Already closed.
    }
  }
  watchers.length = 0;
  watchedDirs.clear();
  cache.clear();
}

async function readGraphPath(orca: OrcaWorkerApi): Promise<string> {
  try {
    const value = await orca.settings.get('graphPath');
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  } catch {
    // Fall through to the host call.
  }
  try {
    const result = await orca.host.call('settings.get', {});
    const value = result.settings.graphPath;
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  } catch {
    // Use the manifest default.
  }
  return DEFAULT_GRAPH_PATH;
}

function formatWorkspaceLabel(projectName: string | null, workspaceName: string): string {
  if (projectName && workspaceName && projectName !== workspaceName) {
    return `${projectName} (${workspaceName})`;
  }
  return projectName || workspaceName;
}

function isFocusedWorkspace(
  workspace: ListedWorkspace,
  context: WorkspaceContextShape | null
): boolean {
  if (!context) return false;
  if (context.workspaceId) return workspaceMatchesId(workspace, context.workspaceId);
  return (
    workspace.name === context.displayName &&
    (workspace.branch ?? '') === context.branch
  );
}

async function readProjectList(orca: OrcaWorkerApi): Promise<{
  failed: boolean;
  projects: Array<{ id?: string; name: string; path: string; hostId?: string | null }>;
}> {
  try {
    const listed = await orca.host.call('project.list', {});
    return {
      failed: false,
      projects: (listed.projects ?? []) as Array<{ id?: string; name: string; path: string; hostId?: string | null }>
    };
  } catch {
    // A failed project.list leaves the host unknown. It may be SSH, so do not probe WSL.
    return { failed: true, projects: [] };
  }
}

async function listedWorkspaces(
  orca: OrcaWorkerApi,
  contextOverride?: WorkspaceContextShape | null
): Promise<WorkspaceListing> {
  const [listed, projectListed, context, relativeGraphPath] = await Promise.all([
    orca.host.call('workspace.list', {}),
    readProjectList(orca),
    contextOverride !== undefined
      ? Promise.resolve(contextOverride)
      : orca.host.call('workspace.readContext', {}),
    readGraphPath(orca)
  ]);
  const projectById = new Map<string, { name: string; path: string; hostId: string | null }>();
  const projectHostByRepoId = new Map<string, string | null>();
  for (const project of projectListed.projects) {
    if (project.id) {
      const hostId = project.hostId ?? null;
      projectById.set(project.id, { name: project.name, path: project.path, hostId });
      projectHostByRepoId.set(project.id, hostId);
    }
  }

  const rows = listed.workspaces ?? [];
  const mapped: ListedWorkspace[] = rows
    .filter((workspace) => typeof workspace.path === 'string' && workspace.path.length > 0)
    .map((workspace) => {
      const projectMeta = workspace.projectId ? projectById.get(workspace.projectId) : undefined;
      const projectName = workspace.project || projectMeta?.name || null;
      const name = workspace.name || workspace.id;
      return {
        id: workspace.id,
        name,
        displayLabel: formatWorkspaceLabel(projectName, name),
        project: projectName,
        projectId: workspace.projectId ?? null,
        projectPath: projectMeta?.path ?? null,
        projectHostId: projectMeta?.hostId ?? null,
        path: workspace.path,
        hostId: workspace.hostId ?? null,
        branch: workspace.branch ?? null
      };
    });

  // A focused id that workspace.list omitted must not be replaced by another row.
  // With no focused id, the first listed workspace is still the fallback.
  const focused =
    mapped.find((workspace) => isFocusedWorkspace(workspace, context)) ??
    (context?.workspaceId ? null : (mapped[0] ?? null));
  if (!focused && !projectListed.failed && context?.workspaceId) {
    const derived = await deriveWorkspaceFromId(context, projectById, relativeGraphPath);
    if (derived) {
      return { workspaces: [derived, ...mapped], focused: derived, context, projectHostByRepoId };
    }
  }
  if (focused) {
    mapped.sort((a, b) => Number(b.id === focused.id) - Number(a.id === focused.id));
  }
  return { workspaces: mapped, focused, context: context ?? null, projectHostByRepoId };
}

function workerPlatform(): NodeJS.Platform {
  return wslProbeForTests?.platform ?? process.platform;
}

function wslProbeOptions(): WorkspaceIdFsProbe {
  if (!wslProbeForTests) return {};
  const probe: WorkspaceIdFsProbe = {};
  if (wslProbeForTests.platform) probe.platform = wslProbeForTests.platform;
  if (wslProbeForTests.distroRoot) probe.distroRoot = wslProbeForTests.distroRoot;
  if (wslProbeForTests.timeoutMs != null) probe.timeoutMs = wslProbeForTests.timeoutMs;
  if (wslProbeForTests.listDistros) {
    probe.listDistros = wslProbeForTests.listDistros;
  } else if (wslListerForTests) {
    probe.listDistros = wslListerForTests;
  }
  return probe;
}

/**
 * When workspace.list omits the focused workspace, recover it from its
 * `<repoId>::<posix path>` id. The distro comes from the matching project.list
 * row when its hostId is a WSL runtime; otherwise the core helper probes
 * distros and accepts the path only when exactly one has the graph file (or,
 * before a first scan, the folder).
 * Non-WSL hostIds and every failure return null so the caller keeps the
 * unlisted-runtime message.
 */
async function deriveWorkspaceFromId(
  context: WorkspaceContextShape,
  projectById: Map<string, { name: string; path: string; hostId: string | null }>,
  relativeGraphPath: string
): Promise<ListedWorkspace | null> {
  const workspaceId = context.workspaceId;
  if (!workspaceId) return null;
  const workspacePath = parseWorkspaceIdPath(workspaceId);
  if (!workspacePath) return null;
  const repoId = workspaceId.slice(0, workspaceId.indexOf('::'));
  const project = projectById.get(repoId);
  const resolved = await resolveWorkspaceIdFsPath(
    workspaceId,
    project?.hostId ?? null,
    relativeGraphPath,
    wslProbeOptions()
  );
  if (!resolved) return null;
  const fallbackName = workspacePath.split('/').filter((segment) => segment.length > 0).pop() || 'workspace';
  const name = context.displayName || fallbackName;
  const projectName = project?.name ?? null;
  const hostId =
    project?.hostId && project.hostId.length > 0
      ? project.hostId
      : `runtime:wsl%3A${encodeURIComponent(resolved.distro)}`;
  return {
    id: workspaceId,
    name,
    displayLabel: formatWorkspaceLabel(projectName, name),
    project: projectName,
    projectId: project ? repoId : null,
    projectPath: null,
    projectHostId: null,
    path: resolved.workspacePath,
    hostId,
    branch: context.branch ?? null,
    idDerived: true,
    resolvedFsPath: resolved.fsPath,
    derivedHasGraph: resolved.hasGraph
  };
}

function isUnlistedRemoteFocus(listing: WorkspaceListing): boolean {
  const context = listing.context;
  if (!context) return false;
  if (context.workspaceId) return findListedWorkspace(listing, context.workspaceId) === undefined;
  return listing.workspaces.length === 0 && context.displayName.length > 0;
}

/** `none` is the id stored when no workspace is open, so it is not an explicit id. */
function concreteWorkspaceId(workspaceId?: string): string | undefined {
  if (!workspaceId || workspaceId === NO_WORKSPACE_ID) return undefined;
  return workspaceId;
}

/** Drive-letter and UNC paths ignore slash style and case. POSIX paths stay case-sensitive. */
function isWindowsWorkspacePath(workspacePath: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(workspacePath) || workspacePath.startsWith('\\\\') || workspacePath.startsWith('//');
}

/**
 * Drops a trailing slash. Windows paths also share one separator and one case;
 * POSIX paths keep their case, the same way an id-derived name drops empty segments.
 */
function normalizedWorkspacePath(workspacePath: string): string {
  if (isWindowsWorkspacePath(workspacePath)) {
    return workspacePath.replace(/\//g, '\\').replace(/\\+$/g, '').toLowerCase();
  }
  return workspacePath
    .split('/')
    .filter((segment) => segment.length > 0)
    .join('/');
}

/** True when this row is the id, or the listed workspace a `<repoId>::<path>` id names. */
function workspaceMatchesId(workspace: ListedWorkspace, workspaceId: string): boolean {
  if (workspace.id === workspaceId) return true;
  const separator = workspaceId.indexOf('::');
  if (separator <= 0) return false;
  const repoId = workspaceId.slice(0, separator);
  const requestedPath = normalizedWorkspacePath(workspaceId.slice(separator + 2));
  if (!repoId || !requestedPath || workspace.projectId !== repoId) return false;
  return normalizedWorkspacePath(workspace.path) === requestedPath;
}

/**
 * workspace.list ids and `<repoId>::<path>` ids name the same workspace.
 * Match the id first, then projectId plus the path. The returned row keeps the listed id.
 */
function findListedWorkspace(listing: WorkspaceListing, workspaceId: string): ListedWorkspace | undefined {
  const byId = listing.workspaces.find((workspace) => workspace.id === workspaceId);
  if (byId) return byId;
  // Two listed rows with the same projectId and path: first wins (rows are focused-first).
  return listing.workspaces.find((workspace) => workspaceMatchesId(workspace, workspaceId));
}

function nonEmptyProjectHostId(workspaceId: string, listing: WorkspaceListing): string | null {
  const separator = workspaceId.indexOf('::');
  if (separator <= 0) return null;
  const hostId = listing.projectHostByRepoId.get(workspaceId.slice(0, separator));
  if (typeof hostId !== 'string' || hostId.length === 0) return null;
  return hostId;
}

function hasHostPrefix(workspaceId: string, prefix: 'ssh:' | 'runtime:'): boolean {
  const decoded = decodeHostId(workspaceId);
  return workspaceId.startsWith(prefix) || decoded.startsWith(prefix);
}

/**
 * An explicit unlisted id is remote when it carries an ssh:/runtime: prefix,
 * its project.list row names a non-local host, or (on win32) it is a POSIX
 * path with no host info. A `<repoId>::<posix path>` id is not remote by itself.
 */
function isRemoteUnlistedWorkspace(workspaceId: string, listing: WorkspaceListing): boolean {
  if (hasHostPrefix(workspaceId, 'ssh:') || hasHostPrefix(workspaceId, 'runtime:')) return true;
  const hostId = nonEmptyProjectHostId(workspaceId, listing);
  if (hostId && hostId !== 'local' && decodeHostId(hostId) !== 'local') return true;
  if (!hostId) {
    return workerPlatform() === 'win32' && parseWorkspaceIdPath(workspaceId) !== null;
  }
  return false;
}

function unlistedWorkspaceError(workspaceId: string, listing: WorkspaceListing): string {
  if (workspaceId === listing.context?.workspaceId) return UNLISTED_RUNTIME_ERROR;
  if (isRemoteUnlistedWorkspace(workspaceId, listing)) {
    return `Workspace ${workspaceId} is in a remote runtime (WSL or SSH) that this worker cannot reach.`;
  }
  return `Workspace ${workspaceId} is not open in this Orca window.`;
}

function unlistedWorkspaceIndex(workspaceId: string, listing: WorkspaceListing): GraphIndex {
  const focused = workspaceId === listing.context?.workspaceId;
  return new GraphIndex(null, null, {
    workspaceId,
    workspaceName: focused ? listing.context?.displayName || workspaceId : workspaceId,
    graphPath: null,
    error: unlistedWorkspaceError(workspaceId, listing)
  });
}

function remoteHostError(hostId: string | null): string {
  const decoded = decodeHostId(hostId ?? '');
  if ((hostId ?? '').startsWith('ssh:') || decoded.startsWith('ssh:')) {
    return 'This workspace is on an SSH remote host, so its files are not reachable from this worker and graphify cannot run here.';
  }
  if (decoded.startsWith('runtime:wsl:')) {
    return 'This workspace runs in a WSL runtime this worker cannot read, so graphify cannot run here.';
  }
  return 'This workspace is on a remote runtime this worker cannot reach, so graphify cannot run here.';
}

function decodeHostId(hostId: string): string {
  try {
    return decodeURIComponent(hostId);
  } catch {
    return hostId;
  }
}

function missingWorkspaceIndex(workspaceId: string | undefined, listing: WorkspaceListing): GraphIndex {
  if (isUnlistedRemoteFocus(listing) && listing.context) {
    return new GraphIndex(null, null, {
      workspaceId: workspaceId || listing.context.workspaceId || NO_WORKSPACE_ID,
      workspaceName: listing.context.displayName || 'Remote workspace',
      graphPath: null,
      error: UNLISTED_RUNTIME_ERROR
    });
  }
  return new GraphIndex(null, null, {
    workspaceId: workspaceId || NO_WORKSPACE_ID,
    workspaceName: 'No workspace',
    graphPath: null,
    error: NO_WORKSPACE_ERROR
  });
}

function unreachableIndex(workspace: ListedWorkspace): GraphIndex {
  return new GraphIndex(null, null, {
    workspaceId: workspace.id,
    workspaceName: workspace.displayLabel,
    graphPath: null,
    error: remoteHostError(workspace.hostId)
  });
}

function scanCommand(mode: GraphSyncMode): string {
  return mode === 'extract' ? 'graphify extract . --code-only' : 'graphify update .';
}

async function focusedWorkspace(
  orca: OrcaWorkerApi,
  contextOverride?: WorkspaceContextShape | null
): Promise<{ workspace: ListedWorkspace | null; context: WorkspaceContextShape | null }> {
  const listing = await listedWorkspaces(orca, contextOverride);
  return { workspace: listing.focused, context: listing.context };
}

function resolveDiskGraphDir(workspace: ListedWorkspace, relativeGraphPath: string): string | null {
  if (workspace.idDerived) {
    return workspace.resolvedFsPath ?? null;
  }
  const workspaceFs = resolveWorkspaceFsPath(workspace.path, workspace.hostId);
  if (workspaceFs && fs.existsSync(resolveGraphFilePath(workspaceFs, relativeGraphPath))) {
    return workspaceFs;
  }
  if (workspace.projectPath && workspace.projectPath !== workspace.path) {
    const projectFs = resolveWorkspaceFsPath(workspace.projectPath, workspace.projectHostId);
    if (
      projectFs &&
      projectFs !== workspaceFs &&
      fs.existsSync(resolveGraphFilePath(projectFs, relativeGraphPath))
    ) {
      return projectFs;
    }
  }
  return workspaceFs;
}

function loadDiskIndex(workspace: ListedWorkspace, relativeGraphPath: string): CacheEntry {
  const graphDir = resolveDiskGraphDir(workspace, relativeGraphPath);
  const index = graphDir
    ? GraphIndex.fromDirectory(graphDir, workspace.id, workspace.displayLabel, relativeGraphPath)
    : unreachableIndex(workspace);
  return {
    index,
    source: 'disk',
    workspacePath: workspace.path,
    graphDir,
    relativeGraphPath
  };
}

function remember(workspaceId: string, entry: CacheEntry): GraphIndex {
  cache.set(workspaceId, entry);
  return entry.index;
}

async function loadDerivedIndex(workspace: ListedWorkspace, relativeGraphPath: string): Promise<CacheEntry> {
  const graphDir = workspace.resolvedFsPath ?? null;
  const graphPath = graphDir ? resolveGraphFilePath(graphDir, relativeGraphPath) : null;
  if (!graphDir || !graphPath) {
    return {
      index: unreachableIndex(workspace),
      source: 'disk',
      workspacePath: workspace.path,
      graphDir,
      relativeGraphPath
    };
  }
  try {
    const rawGraphText = await fs.promises.readFile(graphPath, 'utf8');
    const analysisPath = path.join(path.dirname(graphPath), '.graphify_analysis.json');
    let rawAnalysisText: string | null = null;
    try {
      rawAnalysisText = await fs.promises.readFile(analysisPath, 'utf8');
    } catch {
      rawAnalysisText = null;
    }
    return {
      index: GraphIndex.fromRawText(rawGraphText, rawAnalysisText, {
        workspaceId: workspace.id,
        workspaceName: workspace.displayLabel,
        graphPath,
        headCommit: null
      }),
      source: 'disk',
      workspacePath: workspace.path,
      graphDir,
      relativeGraphPath
    };
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    return {
      index: new GraphIndex(null, null, {
        workspaceId: workspace.id,
        workspaceName: workspace.displayLabel,
        graphPath,
        error: missing
          ? missingGraphError(relativeGraphPath)
          : `Unable to read ${relativeGraphPath}: ${error instanceof Error ? error.message : String(error)}`
      }),
      source: 'disk',
      workspacePath: workspace.path,
      graphDir,
      relativeGraphPath
    };
  }
}

async function ensureDiskIndex(orca: OrcaWorkerApi, workspace: ListedWorkspace): Promise<GraphIndex> {
  const relativeGraphPath = await readGraphPath(orca);
  if (workspace.idDerived) {
    if (!workspace.derivedHasGraph) {
      // Not cached, so a graph created outside the panel shows up on the next request.
      cache.delete(workspace.id);
      return (await loadDerivedIndex(workspace, relativeGraphPath)).index;
    }
    const graphDir = workspace.resolvedFsPath ?? null;
    if (graphDir) {
      // fs.watch has no async setup. The exists check is skipped because the
      // graph file was already confirmed while resolving the id.
      watchGraphFile(orca, workspace.id, graphDir, relativeGraphPath, true);
    }
    const existing = cache.get(workspace.id);
    if (
      existing &&
      existing.source === 'disk' &&
      existing.workspacePath === workspace.path &&
      existing.graphDir === graphDir &&
      existing.relativeGraphPath === relativeGraphPath
    ) {
      return existing.index;
    }
    return remember(workspace.id, await loadDerivedIndex(workspace, relativeGraphPath));
  }
  const graphDir = resolveDiskGraphDir(workspace, relativeGraphPath);
  if (graphDir) {
    watchGraphFile(orca, workspace.id, graphDir, relativeGraphPath);
  }
  const existing = cache.get(workspace.id);
  if (
    existing &&
    existing.source === 'disk' &&
    existing.workspacePath === workspace.path &&
    existing.graphDir === graphDir &&
    existing.relativeGraphPath === relativeGraphPath
  ) {
    return existing.index;
  }
  const entry = loadDiskIndex(workspace, relativeGraphPath);
  return remember(workspace.id, entry);
}

async function resolveIndex(orca: OrcaWorkerApi, workspaceId?: string): Promise<GraphIndex> {
  const requestedId = concreteWorkspaceId(workspaceId);
  // Id-derived WSL rows come from listedWorkspaces and are loaded read-only.
  if (requestedId) {
    const cached = cache.get(requestedId);
    if (cached?.source === 'document') return cached.index;
    const listing = await listedWorkspaces(orca);
    const match = findListedWorkspace(listing, requestedId);
    if (match) return ensureDiskIndex(orca, match);
    if (cached) return cached.index;
    // Never substitute the focused workspace for an id the caller named.
    return unlistedWorkspaceIndex(requestedId, listing);
  }

  const documentEntry = [...cache.values()].find((entry) => entry.source === 'document');
  const listing = await listedWorkspaces(orca);
  if (listing.workspaces.length === 0 && documentEntry) return documentEntry.index;
  if (!listing.focused) return missingWorkspaceIndex(undefined, listing);
  return ensureDiskIndex(orca, listing.focused);
}

async function summarize(
  orca: OrcaWorkerApi,
  input: GraphifyRpcMap['graph.summary']['input']
): Promise<GraphSummary> {
  const filter =
    input.language || input.folder
      ? { language: input.language, folder: input.folder }
      : undefined;
  if (typeof input.rawGraphText === 'string') {
    const { workspaces } = await listedWorkspaces(orca).catch(() => ({
      workspaces: [] as ListedWorkspace[],
      focused: null,
      context: null
    }));
    const match = input.workspaceId
      ? workspaces.find((workspace) => workspace.id === input.workspaceId)
      : undefined;
    const workspaceId = input.workspaceId || match?.id || 'document';
    const index = GraphIndex.fromRawText(input.rawGraphText, input.rawAnalysisText ?? null, {
      workspaceId,
      workspaceName: match?.displayLabel || 'Graph document',
      graphPath: null,
      headCommit: null
    });
    remember(workspaceId, {
      index,
      source: 'document',
      workspacePath: match?.path ?? null,
      graphDir: null,
      relativeGraphPath: await readGraphPath(orca)
    });
    return index.getSummary(filter);
  }
  const index = await resolveIndex(orca, input.workspaceId);
  return index.getSummary(filter);
}

async function listWorkspaceInfos(orca: OrcaWorkerApi): Promise<WorkspaceInfo[]> {
  const relativeGraphPath = await readGraphPath(orca);
  const { workspaces } = await listedWorkspaces(orca);
  return workspaces.map((workspace) => {
    const workspaceFs = workspace.idDerived
      ? workspace.resolvedFsPath ?? null
      : resolveWorkspaceFsPath(workspace.path, workspace.hostId);
    const projectFs =
      !workspace.idDerived && workspace.projectPath && workspace.projectPath !== workspace.path
        ? resolveWorkspaceFsPath(workspace.projectPath, workspace.projectHostId)
        : null;
    const listedHasGraph =
      (workspaceFs != null && fs.existsSync(resolveGraphFilePath(workspaceFs, relativeGraphPath))) ||
      (projectFs != null && fs.existsSync(resolveGraphFilePath(projectFs, relativeGraphPath)));
    const hasGraph = workspace.idDerived ? Boolean(workspace.derivedHasGraph) : listedHasGraph;
    return {
      id: workspace.id,
      name: workspace.displayLabel,
      path: workspace.path,
      branch: workspace.branch,
      hasGraph
    };
  });
}

async function reloadWorkspace(orca: OrcaWorkerApi, workspaceId?: string): Promise<GraphSummary> {
  const requestedId = concreteWorkspaceId(workspaceId);
  const listing = await listedWorkspaces(orca);
  const target = requestedId ? findListedWorkspace(listing, requestedId) : listing.focused;
  if (!target) {
    const cached = requestedId ? cache.get(requestedId) : undefined;
    if (cached) return cached.index.getSummary();
    if (requestedId) return unlistedWorkspaceIndex(requestedId, listing).getSummary();
    return missingWorkspaceIndex(undefined, listing).getSummary();
  }
  cache.delete(target.id);
  const index = await ensureDiskIndex(orca, target);
  const summary = index.getSummary();
  if (!lastFocusedWorkspaceId || target.id === lastFocusedWorkspaceId) {
    publish(orca, summary);
    await updateStatusBar(orca, summary);
  }
  return summary;
}

async function reloadFocused(orca: OrcaWorkerApi): Promise<GraphSummary | null> {
  const { workspace, context } = await focusedWorkspace(orca);
  if (!workspace) {
    const contextId = context?.workspaceId;
    if (contextId) {
      followUnlistedFocus(orca, contextId, false);
      await updateStatusBar(orca, null);
      return null;
    }
    lastFocusedWorkspaceId = null;
    await updateStatusBar(orca, null);
    return null;
  }
  lastFocusedWorkspaceId = workspace.id;
  lastFocusUnlisted = false;
  return reloadWorkspace(orca, workspace.id);
}

async function syncGraph(
  orca: OrcaWorkerApi,
  input: GraphifyRpcMap['graph.sync']['input']
): Promise<GraphSyncResult> {
  const mode: GraphSyncMode = input.mode === 'extract' ? 'extract' : 'update';
  const requestedId = concreteWorkspaceId(input.workspaceId);
  const listing = await listedWorkspaces(orca);
  const target = requestedId ? findListedWorkspace(listing, requestedId) : listing.focused;
  if (!target) {
    return {
      ok: false,
      mode,
      durationMs: 0,
      command: scanCommand(mode),
      error: requestedId
        ? unlistedWorkspaceError(requestedId, listing)
        : isUnlistedRemoteFocus(listing)
          ? UNLISTED_RUNTIME_ERROR
          : NO_WORKSPACE_SCAN_ERROR
    };
  }

  // An id-derived WSL workspace: run graphify inside the distro, never against the UNC path.
  const distro = wslDistroOf(target, workerPlatform());
  if (distro && target.resolvedFsPath) {
    const relativeGraphPath = await readGraphPath(orca);
    orca.log(`Running graphify ${mode} in WSL ${distro}:${target.path}`);
    const fsGraphFile = resolveGraphFilePath(target.resolvedFsPath, relativeGraphPath);
    const result = await runGraphifyInWsl(distro, target.path, fsGraphFile, mode);
    if (!result.ok) return result;
    return { ...result, summary: await reloadAfterSync(orca, { ...target, derivedHasGraph: true }) };
  }

  // Any other id-derived path is read-only. Never spawn graphify against it.
  if (target.idDerived) {
    return {
      ok: false,
      mode,
      durationMs: 0,
      command: scanCommand(mode),
      error: remoteHostError(target.hostId)
    };
  }

  const relativeGraphPath = await readGraphPath(orca);
  const graphDir = resolveDiskGraphDir(target, relativeGraphPath);
  if (!graphDir) {
    return {
      ok: false,
      mode,
      durationMs: 0,
      command: scanCommand(mode),
      error: remoteHostError(target.hostId)
    };
  }
  orca.log(`Running graphify ${mode} in ${graphDir}`);
  const result = await runGraphifySync(graphDir, mode, relativeGraphPath);
  if (!result.ok) {
    return result;
  }

  return { ...result, summary: await reloadAfterSync(orca, target) };
}

async function reloadAfterSync(orca: OrcaWorkerApi, target: ListedWorkspace): Promise<GraphSummary> {
  cache.delete(target.id);
  const index = await ensureDiskIndex(orca, target);
  const summary = index.getSummary();
  if (!lastFocusedWorkspaceId || target.id === lastFocusedWorkspaceId) {
    publish(orca, summary);
    await updateStatusBar(orca, summary);
  }
  return summary;
}

const unmatchedHostIds = new Set<string>();

/**
 * Terminals and agents of a WSL workspace are invisible to the plugin host API
 * (stablyai/orca#30852), but Orca's CLI reaches them with --environment.
 */
async function orcaCliScope(orca: OrcaWorkerApi, workspaceId?: string): Promise<OrcaCliScope | null> {
  const requestedId = concreteWorkspaceId(workspaceId);
  const listing = await listedWorkspaces(orca);
  const workspace = requestedId ? findListedWorkspace(listing, requestedId) : listing.focused;
  const distro = wslDistroOf(workspace, workerPlatform());
  if (!workspace) return null;
  if (!distro) {
    // Logs once per host id, so a change in Orca's WSL host id format doesn't fail silently.
    const hostId = workspace.hostId;
    if (workspace.idDerived && hostId && !unmatchedHostIds.has(hostId)) {
      unmatchedHostIds.add(hostId);
      orca.log(`Workspace host id is not a known WSL runtime, Orca CLI fallback skipped: ${hostId}`);
    }
    return null;
  }
  const environment = await orcaWslEnvironment(distro).catch((error: unknown) => {
    orca.log(`Orca CLI host list failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  });
  if (!environment) {
    orca.log(`No Orca environment found for WSL distro ${distro}, Orca CLI fallback skipped`);
    return null;
  }
  return { environment: ['--environment', environment], worktree: ['--worktree', `id:${workspace.id}`] };
}

async function listCliChatTargets(orca: OrcaWorkerApi, scope: OrcaCliScope): Promise<ChatTarget[]> {
  const list = <T>(kind: 'agent' | 'terminal'): Promise<T | null> =>
    orcaCliJson<T>([kind, 'list', ...scope.worktree, ...scope.environment]).catch((error: unknown) => {
      orca.log(`Orca CLI ${kind} list failed: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    });
  const [agents, terminals] = await Promise.all([
    list<{ agents?: CliAgent[] }>('agent'),
    list<{ terminals?: CliTerminal[] }>('terminal')
  ]);
  return cliChatTargets(agents?.agents ?? [], terminals?.terminals ?? []);
}

async function openEditor(orca: OrcaWorkerApi, input: EditorOpenRequest | undefined): Promise<EditorOpenResult> {
  const sourceFile = input?.sourceFile ?? '';
  const listing = await listedWorkspaces(orca);
  const requestedId = concreteWorkspaceId(input?.workspaceId);
  const workspace = requestedId ? (findListedWorkspace(listing, requestedId) ?? null) : listing.focused;
  if (!workspace) {
    return {
      opened: false,
      note: requestedId ? unlistedWorkspaceError(requestedId, listing) : 'No workspace is open'
    };
  }
  const safe = resolveSafeWorkspaceFile(workspace.path, sourceFile);
  if (!safe) {
    return { opened: false, note: 'Blocked path outside workspace' };
  }
  await orca.host.call('editor.open', { workspaceId: workspace.id, path: sourceFile });
  const line = input?.line;
  return {
    opened: true,
    copiedLocation: line ? `${sourceFile}:L${line}` : undefined,
    note: line ? `Opened ${sourceFile} (jump to L${line})` : undefined
  };
}

function watchGraphFile(
  orca: OrcaWorkerApi,
  workspaceId: string,
  graphDir: string,
  relativeGraphPath: string,
  skipExistsCheck = false
): void {
  const target = resolveGraphFilePath(graphDir, relativeGraphPath);
  const dir = path.dirname(target);
  const fileName = path.basename(target);
  if (watchedDirs.has(dir)) return;
  // Derived WSL paths skip this sync stat. fs.watch itself stays synchronous.
  if (!skipExistsCheck && !fs.existsSync(dir)) return;
  try {
    const watcher = fs.watch(dir, (_event, filename) => {
      if (filename && filename !== fileName && filename !== '.graphify_analysis.json') return;
      scheduleReload(orca, workspaceId);
    });
    watchers.push(watcher);
    watchedDirs.add(dir);
  } catch (error) {
    orca.log(
      `Graph watch failed for ${dir}: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

function scheduleReload(orca: OrcaWorkerApi, workspaceId: string): void {
  const token = generation;
  const pending = debounceTimers.get(workspaceId);
  if (pending) clearTimeout(pending);
  debounceTimers.set(
    workspaceId,
    setTimeout(() => {
      debounceTimers.delete(workspaceId);
      if (token !== generation || activeOrca !== orca) return;
      void reloadWorkspace(orca, workspaceId).catch((error: unknown) => {
        orca.log(`Graph reload failed: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, WATCH_DEBOUNCE_MS)
  );
}

async function syncFocusedWorkspace(
  orca: OrcaWorkerApi,
  token: number,
  contextOverride?: WorkspaceContextShape | null,
  forcePublish = false
): Promise<void> {
  try {
    const { workspace, context } = await focusedWorkspace(orca, contextOverride);
    if (token !== generation) return;
    if (!workspace) {
      const contextId = context?.workspaceId;
      if (contextId) {
        if (followUnlistedFocus(orca, contextId, forcePublish)) {
          await updateStatusBar(orca, null);
        }
        return;
      }
      if (forcePublish || lastFocusedWorkspaceId !== null) {
        lastFocusedWorkspaceId = null;
        await updateStatusBar(orca, null);
      }
      return;
    }
    if (!forcePublish && lastFocusedWorkspaceId === workspace.id && !lastFocusUnlisted) {
      return;
    }
    lastFocusedWorkspaceId = workspace.id;
    lastFocusUnlisted = false;
    const index = await ensureDiskIndex(orca, workspace);
    if (token !== generation) return;
    const summary = index.getSummary();
    publish(orca, summary);
    await updateStatusBar(orca, summary);
  } catch (error) {
    orca.log(`Workspace sync failed: ${error instanceof Error ? error.message : String(error)}`);
    if (token === generation) await updateStatusBar(orca, null);
  }
}

function publish(orca: OrcaWorkerApi, summary: GraphSummary): void {
  orca.panels.post('graph.updated', {
    type: 'graph.updated',
    workspaceId: summary.workspaceId
  });
}

/**
 * An unlisted focus still names a workspace. Remember that id so another workspace
 * is not published, and post graph.updated once when it changes.
 * Returns whether the panel was told.
 */
function followUnlistedFocus(orca: OrcaWorkerApi, contextId: string, forcePublish: boolean): boolean {
  if (!forcePublish && lastFocusedWorkspaceId === contextId) return false;
  lastFocusedWorkspaceId = contextId;
  lastFocusUnlisted = true;
  orca.panels.post('graph.updated', { type: 'graph.updated', workspaceId: contextId });
  return true;
}

async function resolveWorkspaceId(orca: OrcaWorkerApi, workspaceId?: string): Promise<string | undefined> {
  const requestedId = concreteWorkspaceId(workspaceId);
  if (requestedId) return requestedId;
  const { workspace } = await focusedWorkspace(orca);
  return workspace?.id;
}

async function listChatTargets(orca: OrcaWorkerApi, workspaceId?: string): Promise<ChatTarget[]> {
  const scope = await orcaCliScope(orca, workspaceId);
  return scope ? listCliChatTargets(orca, scope) : listHostChatTargets(orca, workspaceId);
}

async function listHostChatTargets(orca: OrcaWorkerApi, workspaceId?: string): Promise<ChatTarget[]> {
  const resolvedId = await resolveWorkspaceId(orca, workspaceId);
  let agents: Array<{
    terminalId: string | null;
    title: string | null;
    agent: string | null;
    state: 'working' | 'blocked' | 'waiting' | 'done';
  }> = [];
  try {
    const listed = await orca.host.call('agents.list', resolvedId ? { workspaceId: resolvedId } : {});
    agents = listed.agents ?? [];
  } catch {
    agents = [];
  }

  let terminals: Array<{ id: string; title?: string }> = [];
  if (resolvedId) {
    try {
      const listed = await orca.host.call('terminal.list', { workspaceId: resolvedId });
      terminals = listed.terminals ?? [];
    } catch {
      terminals = [];
    }
  }

  const ordered = agents
    .map((agent, index) => ({ agent, index }))
    .sort((a, b) => Number(a.agent.state === 'done') - Number(b.agent.state === 'done') || a.index - b.index);

  const targets: ChatTarget[] = [];
  const seen = new Set<string>();
  for (const { agent } of ordered) {
    if (!agent.terminalId || seen.has(agent.terminalId)) continue;
    seen.add(agent.terminalId);
    const name = agent.agent || 'agent';
    targets.push({
      id: agent.terminalId,
      label: `${name} (${agent.title || agent.state})`,
      kind: 'agent',
      agent: agent.agent,
      state: agent.state
    });
  }
  for (const terminal of terminals) {
    if (!terminal.id || seen.has(terminal.id)) continue;
    seen.add(terminal.id);
    targets.push({
      id: terminal.id,
      label: terminal.title || terminal.id,
      kind: 'terminal'
    });
  }
  return targets;
}

async function sendChat(orca: OrcaWorkerApi, input: ChatSendRequest | undefined): Promise<ChatSendResult> {
  const request = input ?? { text: '' };
  const scope = await orcaCliScope(orca, request.workspaceId);
  const targets = scope
    ? await listCliChatTargets(orca, scope)
    : await listHostChatTargets(orca, request.workspaceId);
  const target = request.targetId ? targets.find((item) => item.id === request.targetId) : targets[0];
  if (!target) {
    return {
      ok: false,
      delivery: 'terminal',
      error: request.targetId ? `Unknown target: ${request.targetId}` : 'No chat target available'
    };
  }
  if (scope) return sendCliChat(scope, target, request.text, Boolean(request.enter));
  try {
    const res = await orca.host.call('terminal.sendText', {
      terminalId: target.id,
      text: request.text,
      enter: Boolean(request.enter)
    });
    return { ok: Boolean(res?.accepted), delivery: 'terminal', targetLabel: target.label };
  } catch (error) {
    return {
      ok: false,
      delivery: 'terminal',
      targetLabel: target.label,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

async function launchAgent(
  orca: OrcaWorkerApi,
  input: AgentLaunchRequest | undefined
): Promise<AgentLaunchResult> {
  const agent = input?.agent ?? '';
  if (!LAUNCHABLE_AGENTS.has(agent)) {
    return { ok: false, error: `Unknown agent: ${agent || 'missing'}` };
  }
  const scope = await orcaCliScope(orca, input?.workspaceId);
  if (scope) {
    try {
      const args = ['agent', 'launch', '--agent', agent, ...scope.worktree, `--prompt=${input?.prompt ?? ''}`];
      const result = await orcaCliJson<{ outcome?: { kind?: string }; receipt?: { detail?: string } }>(
        [...args, ...scope.environment],
        60_000
      );
      // Orca picks chat or terminal from the user's Chat | CLI setting and says why.
      orca.log(`Agent launched as ${result?.outcome?.kind ?? 'unknown'}: ${result?.receipt?.detail ?? 'no detail'}`);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
  const workspaceId = await resolveWorkspaceId(orca, input?.workspaceId);
  if (!workspaceId) {
    return { ok: false, error: 'No workspace is open' };
  }
  try {
    const res = await orca.host.call('agent.launch', {
      workspaceId,
      agent,
      prompt: input?.prompt ?? ''
    });
    return { ok: true, terminalId: res.terminalId };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function postNavigate(orca: OrcaWorkerApi, input: unknown): { ok: boolean } {
  const payload = sanitizeNavPayload(input);
  if (!payload) return { ok: false };
  orca.panels.post('graph.navigate', { type: 'graph.navigate', payload });
  return { ok: true };
}

function startNavWatch(orca: OrcaWorkerApi): void {
  const dir = path.dirname(NAV_BRIDGE_FILE);
  const base = path.basename(NAV_BRIDGE_FILE);
  try {
    const current = readNavSignal();
    if (current && current.ts > lastNavTs) lastNavTs = current.ts;
    const watcher = fs.watch(dir, (_event, filename) => {
      if (filename && filename !== base && !String(filename).endsWith(base)) return;
      forwardNavSignal(orca);
    });
    watcher.on('error', () => {
      try {
        watcher.close();
      } catch {
        // Already closed.
      }
    });
    watchers.push(watcher);
  } catch (error) {
    orca.log(`Nav bridge watch failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function forwardNavSignal(orca: OrcaWorkerApi): void {
  if (activeOrca !== orca) return;
  try {
    const signal = readNavSignal();
    if (!signal || signal.ts <= lastNavTs) return;
    lastNavTs = signal.ts;
    const payload = sanitizeNavPayload(signal.payload);
    if (!payload) return;
    orca.panels.post('graph.navigate', { type: 'graph.navigate', payload });
  } catch (error) {
    orca.log(`Nav bridge read failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function updateStatusBar(orca: OrcaWorkerApi, summary: GraphSummary | null): Promise<void> {
  let text = 'Graphify';
  let tone: 'neutral' | 'success' | 'warning' = 'neutral';
  let tooltip = 'Open Graphify Studio';
  if (!summary || !summary.loaded) {
    tone = 'neutral';
    tooltip = summary?.error || 'No graph loaded';
  } else if (summary.freshness.isStale) {
    tone = 'warning';
    text = 'Graphify stale';
    tooltip = 'Graph is behind HEAD';
  } else {
    tone = 'success';
    tooltip = 'Graph is up to date';
  }
  await orca.host.call('statusBar.update', {
    id: 'graphify-status',
    text,
    tone,
    tooltip
  });
}

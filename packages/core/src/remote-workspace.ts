import fs from 'node:fs';
import path from 'node:path';
import { execFileText, resolveWslExe } from './exec.js';

/**
 * Path the worker's `fs` can read for an Orca workspace, or null when that
 * workspace lives on a host this process cannot reach (SSH, or a WSL runtime
 * whose path is not already on the local disk).
 *
 * `runtime:wsl%3A<distro>` plus a Linux path becomes `\\wsl.localhost\<distro>\...`
 * on win32. Paths that are already `\\wsl.localhost` or `\\wsl$` UNC shares are
 * returned unchanged. `local` and a missing host id are returned unchanged.
 */
export function resolveWorkspaceFsPath(
  workspacePath: string,
  hostId: string | null,
  platform: NodeJS.Platform = process.platform
): string | null {
  if (hostId == null || hostId.length === 0 || hostId === 'local') {
    return workspacePath;
  }

  const decoded = decodeHostId(hostId);
  if (hostId.startsWith('ssh:') || decoded.startsWith('ssh:')) {
    return null;
  }

  const distro = wslDistro(decoded);
  if (!distro) {
    return pathIsReachable(workspacePath) ? workspacePath : null;
  }

  if (isWslUnc(workspacePath)) {
    return workspacePath;
  }

  if (platform === 'win32' && isPosixAbsolute(workspacePath)) {
    return toWslUnc(distro, workspacePath);
  }

  if (pathIsReachable(workspacePath)) {
    return workspacePath;
  }

  return null;
}

function decodeHostId(hostId: string): string {
  try {
    return decodeURIComponent(hostId);
  } catch {
    return hostId;
  }
}

function wslDistro(decodedHostId: string): string | null {
  const match = /^runtime:wsl:(.+)$/i.exec(decodedHostId);
  const distro = match?.[1]?.trim() ?? '';
  return distro.length > 0 ? distro : null;
}

function isWslUnc(workspacePath: string): boolean {
  return /^\\\\wsl\.localhost\\/i.test(workspacePath) || /^\\\\wsl\$\\/i.test(workspacePath);
}

function isPosixAbsolute(workspacePath: string): boolean {
  return workspacePath.startsWith('/') && !workspacePath.startsWith('//');
}

function toWslUnc(distro: string, workspacePath: string): string {
  const rest = workspacePath
    .split(/[/\\]+/)
    .filter((segment) => segment.length > 0)
    .join('\\');
  return `\\\\wsl.localhost\\${distro}\\${rest}`;
}

function pathIsReachable(workspacePath: string): boolean {
  try {
    return fs.existsSync(workspacePath);
  } catch {
    return false;
  }
}

const WSL_LOCALHOST_ROOT = '\\\\wsl.localhost\\';
const WSL_LEGACY_ROOT = '\\\\wsl$\\';
const DEFAULT_LISTING_TIMEOUT_MS = 2000;
/** A cold start of WSL can take several seconds; the lister caches the late result. */
const WSL_EXE_LIST_TIMEOUT_MS = 15_000;
const DEFAULT_LISTING_TTL_MS = 30_000;

export interface WslDistroEntry {
  distro: string;
  root: string;
}

export interface WslShareEntry {
  name: string;
  isFile(): boolean;
}

export interface WorkspaceIdFsProbe {
  platform?: NodeJS.Platform;
  listDistros?: () => MaybePromise<Array<string | WslDistroEntry>>;
  distroRoot?: (distro: string, root: string) => string;
  exists?: (fsPath: string) => MaybePromise<boolean>;
  /** Bound for the whole resolve call, including listing and the graph check. */
  timeoutMs?: number;
}

type MaybePromise<T> = T | Promise<T>;

export interface WslDistroListerOptions {
  readdir?: (root: string) => Promise<WslShareEntry[]>;
  /** Bound for both shares together. Defaults to 2000. */
  timeoutMs?: number;
  /** How long a finished listing is reused. A timeout is not cached. */
  ttlMs?: number;
  /** Used when neither share can be listed. Defaults to `wsl.exe --list --quiet`. */
  listFallback?: () => Promise<WslDistroEntry[]>;
}

export interface ResolvedWorkspaceIdFs {
  workspacePath: string;
  fsPath: string;
  distro: string;
  /** False when only the folder was found, so a first scan can still create the graph. */
  hasGraph: boolean;
}

/**
 * Absolute POSIX path carried by an Orca workspace id of the form
 * `<repoId>::<absolute POSIX path>`, or null when the id is not that shape.
 * Splits on the first `::` only. Rejects Windows, UNC, relative, empty, and
 * traversal paths.
 */
export function parseWorkspaceIdPath(workspaceId: string): string | null {
  const separator = workspaceId.indexOf('::');
  if (separator <= 0) return null;
  const workspacePath = workspaceId.slice(separator + 2);
  if (!isSafePosixAbsolute(workspacePath)) return null;
  return workspacePath;
}

/**
 * Directory the worker can read for a `<repoId>::<posix path>` id on win32.
 *
 * A `runtime:wsl:<distro>` hostId selects that distro and does not list
 * shares. Its path uses the same root builder as a listed distro, with
 * `\\wsl.localhost\` as the share root (a plain distro name means that
 * share). With no hostId, the path is accepted only when exactly one distro
 * has `relativeGraphPath` or, when none has it, exactly one has the folder.
 * SSH, local, and any other hostId return null.
 * Off win32 this always returns null.
 *
 * `timeoutMs` bounds the whole call, including the listing and every graph
 * exists check. A check that never settles makes the result null, because
 * uniqueness is then unknown.
 */
export function resolveWorkspaceIdFsPath(
  workspaceId: string,
  hostId: string | null,
  relativeGraphPath: string,
  probe?: WorkspaceIdFsProbe
): Promise<ResolvedWorkspaceIdFs | null> {
  const timeoutMs = probe?.timeoutMs ?? DEFAULT_LISTING_TIMEOUT_MS;
  return withTimeout(
    resolveWorkspaceIdFsPathInner(workspaceId, hostId, relativeGraphPath, probe),
    timeoutMs,
    null
  );
}

async function resolveWorkspaceIdFsPathInner(
  workspaceId: string,
  hostId: string | null,
  relativeGraphPath: string,
  probe?: WorkspaceIdFsProbe
): Promise<ResolvedWorkspaceIdFs | null> {
  const workspacePath = parseWorkspaceIdPath(workspaceId);
  if (!workspacePath) return null;
  const platform = probe?.platform ?? process.platform;
  if (platform !== 'win32') return null;
  if (!isSafeRelativeGraphPath(relativeGraphPath)) return null;

  const host = classifyWorkspaceHost(hostId);
  if (host.kind === 'reject') return null;

  const exists = probe?.exists ?? defaultExists;
  const distroRoot = probe?.distroRoot;
  if (host.kind === 'wsl') {
    return acceptDistro(host.distro, WSL_LOCALHOST_ROOT, workspacePath, relativeGraphPath, distroRoot, exists);
  }

  const listed = await readDistroEntries(probe?.listDistros ?? sharedWslDistroLister());
  const checks = await Promise.all(
    listed.map((entry) =>
      acceptDistro(entry.distro, entry.root, workspacePath, relativeGraphPath, distroRoot, exists)
    )
  );
  const found = checks.filter((candidate) => candidate !== null);
  const withGraph = found.filter((candidate) => candidate.hasGraph);
  const candidates = withGraph.length > 0 ? withGraph : found;
  return candidates.length === 1 ? candidates[0] : null;
}

/**
 * Lists WSL distros under `\\wsl.localhost\`, then `\\wsl$\` when that share
 * cannot be read. Never rejects: errors and timeouts yield `[]`. The returned
 * function caches every finished listing for `ttlMs` and shares one listing
 * that is already in flight. A timeout does not cache `[]`: the listing keeps
 * running, and its result is cached once it arrives.
 *
 * The default readdir is `fs.promises.readdir`.
 */
export function createWslDistroLister(
  options?: WslDistroListerOptions
): () => Promise<WslDistroEntry[]> {
  const readdir = options?.readdir ?? defaultReaddir;
  const listFallback = options?.listFallback ?? listDistrosWithWslExe;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_LISTING_TIMEOUT_MS;
  const ttlMs = options?.ttlMs ?? DEFAULT_LISTING_TTL_MS;
  let cached: { at: number; value: WslDistroEntry[] } | null = null;
  let inflight: Promise<WslDistroEntry[]> | null = null;

  return function listWslDistros(): Promise<WslDistroEntry[]> {
    if (cached && Date.now() - cached.at < ttlMs) return Promise.resolve(cached.value);
    // The listing keeps running after a timeout, so a slow cold start of WSL still fills the cache.
    inflight ??= readShares(readdir, listFallback)
      .catch(() => [] as WslDistroEntry[])
      .then((value) => {
        cached = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        inflight = null;
      });
    return withTimeout(inflight, timeoutMs, [] as WslDistroEntry[]);
  };
}

function sharedWslDistroLister(): () => Promise<WslDistroEntry[]> {
  sharedLister ??= createWslDistroLister();
  return sharedLister;
}

let sharedLister: (() => Promise<WslDistroEntry[]>) | null = null;

function isSafePosixAbsolute(workspacePath: string): boolean {
  if (!workspacePath.startsWith('/') || workspacePath.startsWith('//')) return false;
  if (workspacePath.includes('\\')) return false;
  if (/^[A-Za-z]:/.test(workspacePath)) return false;
  const segments = workspacePath.split('/');
  let sawName = false;
  for (const segment of segments) {
    if (segment === '.' || segment === '..') return false;
    if (segment.length > 0) sawName = true;
  }
  return sawName;
}

function isSafeRelativeGraphPath(relativeGraphPath: string): boolean {
  if (!relativeGraphPath || path.isAbsolute(relativeGraphPath)) return false;
  if (relativeGraphPath.startsWith('\\') || /^[A-Za-z]:/.test(relativeGraphPath)) return false;
  const segments = relativeGraphPath.split(/[/\\]+/).filter((segment) => segment.length > 0);
  if (segments.length === 0) return false;
  return segments.every((segment) => segment !== '.' && segment !== '..');
}

function isSafeDistroName(distro: string): boolean {
  if (!distro || distro === '.' || distro === '..') return false;
  return !/[/\\]/.test(distro);
}

type HostClass = { kind: 'probe' } | { kind: 'wsl'; distro: string } | { kind: 'reject' };

function classifyWorkspaceHost(hostId: string | null): HostClass {
  if (hostId == null || hostId.length === 0) return { kind: 'probe' };
  const decoded = decodeHostId(hostId);
  if (hostId.startsWith('ssh:') || decoded.startsWith('ssh:') || hostId === 'local' || decoded === 'local') {
    return { kind: 'reject' };
  }
  const distro = wslDistro(decoded);
  if (!distro || !isSafeDistroName(distro)) return { kind: 'reject' };
  return { kind: 'wsl', distro };
}

async function acceptDistro(
  distro: string,
  shareRoot: string,
  workspacePath: string,
  relativeGraphPath: string,
  distroRoot: ((distro: string, root: string) => string) | undefined,
  exists: (fsPath: string) => MaybePromise<boolean>
): Promise<ResolvedWorkspaceIdFs | null> {
  if (!isSafeDistroName(distro)) return null;
  const fsPath = workspaceDirectory(distro, shareRoot, workspacePath, distroRoot);
  const graphPath = graphFilePath(fsPath, relativeGraphPath, distroRoot != null);
  const hasGraph = await callExists(exists, graphPath);
  if (!hasGraph && !(await callExists(exists, fsPath))) return null;
  return { workspacePath, fsPath, distro, hasGraph };
}

function workspaceDirectory(
  distro: string,
  shareRoot: string,
  workspacePath: string,
  distroRoot: ((distro: string, root: string) => string) | undefined
): string {
  const segments = workspacePath.split('/').filter((segment) => segment.length > 0);
  const base = distroRoot ? distroRoot(distro, shareRoot) : `${shareRoot}${distro}`;
  if (distroRoot) return path.join(base, ...segments);
  return `${base}\\${segments.join('\\')}`;
}

function graphFilePath(fsPath: string, relativeGraphPath: string, customRoot: boolean): string {
  const segments = relativeGraphPath.split(/[/\\]+/).filter((segment) => segment.length > 0);
  if (customRoot) return path.join(fsPath, ...segments);
  return `${fsPath}\\${segments.join('\\')}`;
}

async function callExists(exists: (fsPath: string) => MaybePromise<boolean>, fsPath: string): Promise<boolean> {
  try {
    return await exists(fsPath);
  } catch {
    return false;
  }
}

async function defaultExists(fsPath: string): Promise<boolean> {
  try {
    await fs.promises.access(fsPath);
    return true;
  } catch {
    return false;
  }
}

async function readDistroEntries(
  listDistros: () => MaybePromise<Array<string | WslDistroEntry>>
): Promise<WslDistroEntry[]> {
  try {
    const listed = await listDistros();
    if (!Array.isArray(listed)) return [];
    const entries: WslDistroEntry[] = [];
    for (const item of listed) {
      const entry = normalizeDistroEntry(item);
      if (entry) entries.push(entry);
    }
    return entries;
  } catch {
    return [];
  }
}

function normalizeDistroEntry(item: string | WslDistroEntry): WslDistroEntry | null {
  if (typeof item === 'string') {
    return isSafeDistroName(item) ? { distro: item, root: WSL_LOCALHOST_ROOT } : null;
  }
  if (!item || typeof item.distro !== 'string' || typeof item.root !== 'string') return null;
  if (!isSafeDistroName(item.distro)) return null;
  return { distro: item.distro, root: item.root };
}

async function defaultReaddir(root: string): Promise<WslShareEntry[]> {
  const entries = await fs.promises.readdir(root, { withFileTypes: true });
  return entries;
}

async function readShares(
  readdir: (root: string) => Promise<WslShareEntry[]>,
  listFallback: () => Promise<WslDistroEntry[]>
): Promise<WslDistroEntry[]> {
  const primary = await readShare(readdir, WSL_LOCALHOST_ROOT);
  if (primary !== null) return primary;
  const legacy = await readShare(readdir, WSL_LEGACY_ROOT);
  if (legacy !== null) return legacy;
  // Node can't list a bare UNC root: readdir of \\wsl.localhost\ resolves to C:\wsl.localhost\.
  return listFallback();
}

/** Distro names from `wsl.exe --list --quiet`, all under the \\wsl.localhost\ share. */
async function listDistrosWithWslExe(): Promise<WslDistroEntry[]> {
  const wslExe = resolveWslExe();
  if (!wslExe) return [];
  const result = await execFileText(wslExe, ['--list', '--quiet'], { timeoutMs: WSL_EXE_LIST_TIMEOUT_MS });
  if (result.error) return [];
  return result.stdout
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(isSafeDistroName)
    .map((distro) => ({ distro, root: WSL_LOCALHOST_ROOT }));
}

/** A share that can be read, including an empty one, or null when it failed. */
async function readShare(
  readdir: (root: string) => Promise<WslShareEntry[]>,
  root: string
): Promise<WslDistroEntry[] | null> {
  try {
    const entries = await readdir(root);
    if (!Array.isArray(entries)) return null;
    const listed: WslDistroEntry[] = [];
    for (const entry of entries) {
      if (!entry || typeof entry.name !== 'string') continue;
      if (typeof entry.isFile === 'function' && entry.isFile()) continue;
      if (!isSafeDistroName(entry.name)) continue;
      listed.push({ distro: entry.name, root });
    }
    return listed;
  } catch {
    return null;
  }
}

function withTimeout<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(fallback), ms);
    work.then(
      (value) => finish(value),
      () => finish(fallback)
    );
  });
}

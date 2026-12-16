import fs from 'node:fs';
import path from 'node:path';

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

export interface WorkspaceIdFsProbe {
  platform?: NodeJS.Platform;
  listDistros?: () => string[];
  distroRoot?: (distro: string) => string;
  exists?: (fsPath: string) => boolean;
}

export interface ResolvedWorkspaceIdFs {
  workspacePath: string;
  fsPath: string;
  distro: string;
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
 * A `runtime:wsl:<distro>` hostId selects that distro. With no hostId, the
 * path is accepted only when exactly one distro has `relativeGraphPath`.
 * SSH, local, and any other hostId return null. Off win32 this always
 * returns null.
 *
 * The default distro listing reads `\\wsl.localhost\` and falls back to
 * `\\wsl$\`. Any error, including both shares missing, yields `[]`.
 */
export function resolveWorkspaceIdFsPath(
  workspaceId: string,
  hostId: string | null,
  relativeGraphPath: string,
  probe?: WorkspaceIdFsProbe
): ResolvedWorkspaceIdFs | null {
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
    return acceptDistro(host.distro, workspacePath, relativeGraphPath, distroRoot, exists);
  }

  const distros = readDistroNames(probe?.listDistros ?? listDefaultWslDistros);
  let match: ResolvedWorkspaceIdFs | null = null;
  for (const distro of distros) {
    const candidate = acceptDistro(distro, workspacePath, relativeGraphPath, distroRoot, exists);
    if (!candidate) continue;
    if (match) return null;
    match = candidate;
  }
  return match;
}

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

function acceptDistro(
  distro: string,
  workspacePath: string,
  relativeGraphPath: string,
  distroRoot: ((distro: string) => string) | undefined,
  exists: (fsPath: string) => boolean
): ResolvedWorkspaceIdFs | null {
  if (!isSafeDistroName(distro)) return null;
  const fsPath = workspaceDirectory(distro, workspacePath, distroRoot);
  const graphPath = graphFilePath(fsPath, relativeGraphPath, distroRoot != null);
  if (!callExists(exists, graphPath)) return null;
  return { workspacePath, fsPath, distro };
}

function workspaceDirectory(
  distro: string,
  workspacePath: string,
  distroRoot: ((distro: string) => string) | undefined
): string {
  const segments = workspacePath.split('/').filter((segment) => segment.length > 0);
  if (distroRoot) return path.join(distroRoot(distro), ...segments);
  return `${WSL_LOCALHOST_ROOT}${distro}\\${segments.join('\\')}`;
}

function graphFilePath(fsPath: string, relativeGraphPath: string, customRoot: boolean): string {
  const segments = relativeGraphPath.split(/[/\\]+/).filter((segment) => segment.length > 0);
  if (customRoot) return path.join(fsPath, ...segments);
  return `${fsPath}\\${segments.join('\\')}`;
}

function callExists(exists: (fsPath: string) => boolean, fsPath: string): boolean {
  try {
    return exists(fsPath);
  } catch {
    return false;
  }
}

function defaultExists(fsPath: string): boolean {
  try {
    return fs.existsSync(fsPath);
  } catch {
    return false;
  }
}

function readDistroNames(listDistros: () => string[]): string[] {
  try {
    const listed = listDistros();
    if (!Array.isArray(listed)) return [];
    return listed.filter((name): name is string => typeof name === 'string' && name.length > 0);
  } catch {
    return [];
  }
}

/**
 * Directory names under `\\wsl.localhost\`, or under `\\wsl$\` when that
 * share cannot be read. Errors from either share become an empty list.
 * Not exercised on a real Windows host in this repo's CI.
 */
function listDefaultWslDistros(): string[] {
  return readShareDirectories(WSL_LOCALHOST_ROOT) ?? readShareDirectories(WSL_LEGACY_ROOT) ?? [];
}

function readShareDirectories(root: string): string[] | null {
  try {
    const entries = fs.readdirSync(root, { withFileTypes: true });
    const names: string[] = [];
    for (const entry of entries) {
      if (typeof entry.isFile === 'function' && entry.isFile()) continue;
      const name = entry.name;
      if (!isSafeDistroName(name)) continue;
      names.push(name);
    }
    return names;
  } catch {
    return null;
  }
}

import fs from 'node:fs';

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

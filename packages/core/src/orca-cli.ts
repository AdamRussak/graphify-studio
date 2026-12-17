import os from 'node:os';
import path from 'node:path';
import { execFileText, findExecutable, pathDirs } from './exec.js';

/**
 * Orca's own CLI, for workspaces the plugin host API can't reach yet (WSL runtimes,
 * stablyai/orca#30852). The CLI can address them with `--environment`.
 */

const ORCA_CLI_TIMEOUT_MS = 20_000;

/** Absolute path of `orca.exe` on Windows, or null. Never the `orca.cmd` wrapper (that needs a shell). */
export function resolveOrcaCli(): string | null {
  if (process.platform !== 'win32') return null;
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return findExecutable('orca.exe', [...pathDirs(), path.join(localAppData, 'Programs', 'orca', 'resources', 'bin')]);
}

/** Runs `orca <args> --json` and returns its `result`. Throws with the CLI's error message. */
export async function orcaCliJson<T>(args: string[], timeoutMs = ORCA_CLI_TIMEOUT_MS): Promise<T> {
  const cli = resolveOrcaCli();
  if (!cli) throw new Error('Orca CLI (orca.exe) not found');
  const res = await execFileText(cli, [...args, '--json'], { timeoutMs });
  let parsed: { ok?: boolean; result?: T; error?: { message?: string } } | null = null;
  try {
    parsed = JSON.parse(res.stdout);
  } catch {
    parsed = null;
  }
  if (parsed?.ok) return parsed.result as T;
  throw new Error(parsed?.error?.message || res.stderr.trim() || res.error?.message || `orca ${args[0]} failed`);
}

/** `--environment` value for a WSL distro: the name of host `wsl:<distro>` in `orca host list --include-wsl`. */
export async function orcaWslEnvironment(distro: string): Promise<string | null> {
  const result = await orcaCliJson<{ hosts?: Array<{ kind?: string; id?: string; name?: string }> }>([
    'host',
    'list',
    '--include-wsl'
  ]);
  const id = `wsl:${distro.toLowerCase()}`;
  return result.hosts?.find((host) => host.kind === 'environment' && host.id?.toLowerCase() === id)?.name ?? null;
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GraphSyncMode, GraphSyncResult } from '@graphify-studio/protocol';
import { execFileText, findExecutable, pathDirs, resolveWslExe } from './exec.js';
import { resolveGraphFilePath } from './loader.js';

type SyncResult = Omit<GraphSyncResult, 'summary'>;

const inFlightRepos = new Set<string>();
const SYNC_TIMEOUT_MS = 115_000;
const MAX_OUTPUT_CHARS = 3000;

function extraBinDirs(): string[] {
  return [path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin'];
}

function augmentedPath(currentPath = process.env.PATH ?? ''): string {
  const parts = currentPath.split(path.delimiter).filter(Boolean);
  for (const dir of extraBinDirs()) {
    if (!parts.includes(dir)) parts.unshift(dir);
  }
  return parts.join(path.delimiter);
}

export function resolveGraphifyBin(): string | null {
  const override = process.env.GRAPHIFY_BIN?.trim();
  if (override) {
    if (path.isAbsolute(override)) {
      return fs.existsSync(override) ? override : null;
    }
    return override;
  }
  const exeName = process.platform === 'win32' ? 'graphify.exe' : 'graphify';
  return findExecutable(exeName, [...pathDirs(), ...extraBinDirs()]);
}

function truncateTail(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= MAX_OUTPUT_CHARS) return trimmed;
  return trimmed.slice(trimmed.length - MAX_OUTPUT_CHARS);
}

function graphifyArgs(mode: GraphSyncMode, graphFile: string): { mode: GraphSyncMode; args: string[] } {
  const effective: GraphSyncMode = mode === 'update' && !fs.existsSync(graphFile) ? 'extract' : mode;
  return { mode: effective, args: effective === 'extract' ? ['extract', '.', '--code-only'] : ['update', '.'] };
}

/** Shared by the local and the WSL runner: one scan per key, output folded into a SyncResult. */
async function runGraphifyProcess(
  key: string,
  mode: GraphSyncMode,
  command: string,
  run: () => Promise<{ stdout: string; stderr: string; error: Error | null }>
): Promise<SyncResult> {
  if (inFlightRepos.has(key)) {
    return { ok: false, mode, durationMs: 0, command, error: 'A graphify scan is already running for this workspace.' };
  }
  const startedAt = Date.now();
  inFlightRepos.add(key);
  try {
    const result = await run();
    const durationMs = Date.now() - startedAt;
    const output = truncateTail([result.stdout, result.stderr].filter(Boolean).join('\n')) || undefined;
    if (result.error) {
      return { ok: false, mode, durationMs, command, output, error: result.error.message || `graphify ${mode} failed` };
    }
    return { ok: true, mode, durationMs, command, output };
  } finally {
    inFlightRepos.delete(key);
  }
}

export async function runGraphifySync(
  repoDir: string,
  mode: GraphSyncMode = 'update',
  relativeGraphPath = 'graphify-out/graph.json'
): Promise<SyncResult> {
  const resolvedRepo = path.resolve(repoDir);
  const graphify = graphifyArgs(mode, resolveGraphFilePath(resolvedRepo, relativeGraphPath));
  const command = `graphify ${graphify.args.join(' ')}`;
  const bin = resolveGraphifyBin();
  if (!bin) {
    return {
      ok: false,
      mode: graphify.mode,
      durationMs: 0,
      command,
      error: 'graphify CLI not found. Install with: uv tool install "graphifyy[leiden,watch]"'
    };
  }
  return runGraphifyProcess(resolvedRepo, graphify.mode, command, () =>
    execFileText(bin, graphify.args, {
      cwd: resolvedRepo,
      timeoutMs: SYNC_TIMEOUT_MS,
      env: { ...process.env, PATH: augmentedPath(process.env.PATH) }
    })
  );
}

/**
 * Runs graphify inside a WSL distro through wsl.exe, for workspaces in a WSL runtime that the
 * Windows worker can only read over \\wsl.localhost. `fsGraphFile` is that readable path of
 * graph.json, used to pick update vs extract. Only `distro` and `linuxPath` vary; the shell
 * script is fixed.
 */
export async function runGraphifyInWsl(
  distro: string,
  linuxPath: string,
  fsGraphFile: string,
  mode: GraphSyncMode = 'update'
): Promise<SyncResult> {
  const graphify = graphifyArgs(mode, fsGraphFile);
  const command = `graphify ${graphify.args.join(' ')}`;
  const wslExe = resolveWslExe();
  if (!wslExe || !/^[A-Za-z0-9._-]+$/.test(distro) || !linuxPath.startsWith('/') || linuxPath.split('/').includes('..')) {
    return { ok: false, mode: graphify.mode, durationMs: 0, command, error: 'Cannot run graphify in this WSL workspace.' };
  }
  // Login shell so ~/.local/bin (uv tools) is on PATH; fall back to uv's default location.
  const args = graphify.args.join(' ');
  const script = `if command -v graphify >/dev/null 2>&1; then exec graphify ${args}; else exec "$HOME/.local/bin/graphify" ${args}; fi`;
  return runGraphifyProcess(`wsl:${distro}:${linuxPath}`, graphify.mode, command, () =>
    execFileText(wslExe, ['-d', distro, '--cd', linuxPath, '--', 'bash', '-lc', script], { timeoutMs: SYNC_TIMEOUT_MS })
  );
}

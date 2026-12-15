import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GraphSyncMode, GraphSyncResult } from '@graphify-studio/protocol';
import { resolveGraphFilePath } from './loader.js';

const inFlightRepos = new Set<string>();
const SYNC_TIMEOUT_MS = 115_000;
const MAX_OUTPUT_CHARS = 3000;

function augmentedPath(currentPath = process.env.PATH ?? ''): string {
  const home = os.homedir();
  const candidates = [
    path.join(home, '.local', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin'
  ];
  const parts = currentPath.split(path.delimiter).filter(Boolean);
  for (const dir of candidates) {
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

  const home = os.homedir();
  const searchDirs = [
    ...(process.env.PATH ?? '').split(path.delimiter).filter(Boolean),
    path.join(home, '.local', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin'
  ];

  const exeName = process.platform === 'win32' ? 'graphify.exe' : 'graphify';
  for (const dir of searchDirs) {
    const full = path.join(dir, exeName);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function truncateTail(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= MAX_OUTPUT_CHARS) return trimmed;
  return trimmed.slice(trimmed.length - MAX_OUTPUT_CHARS);
}

export async function runGraphifySync(
  repoDir: string,
  mode: GraphSyncMode = 'update',
  relativeGraphPath = 'graphify-out/graph.json'
): Promise<Omit<GraphSyncResult, 'summary'>> {
  const startedAt = Date.now();
  const resolvedRepo = path.resolve(repoDir);
  const graphFile = resolveGraphFilePath(resolvedRepo, relativeGraphPath);
  const effectiveMode: GraphSyncMode =
    mode === 'update' && !fs.existsSync(graphFile) ? 'extract' : mode;
  const args = effectiveMode === 'extract' ? ['extract', '.', '--code-only'] : ['update', '.'];
  const command = `graphify ${args.join(' ')}`;

  if (inFlightRepos.has(resolvedRepo)) {
    return {
      ok: false,
      mode: effectiveMode,
      durationMs: 0,
      command,
      error: 'A graphify scan is already running for this workspace.'
    };
  }

  const bin = resolveGraphifyBin();
  if (!bin) {
    return {
      ok: false,
      mode: effectiveMode,
      durationMs: Date.now() - startedAt,
      command,
      error: 'graphify CLI not found. Install with: uv tool install "graphifyy[leiden,watch]"'
    };
  }

  inFlightRepos.add(resolvedRepo);
  try {
    const result = await new Promise<{ stdout: string; stderr: string; err: Error | null }>((resolve) => {
      execFile(
        bin,
        args,
        {
          cwd: resolvedRepo,
          timeout: SYNC_TIMEOUT_MS,
          maxBuffer: 4 * 1024 * 1024,
          env: {
            ...process.env,
            PATH: augmentedPath(process.env.PATH)
          }
        },
        (err, stdout, stderr) => {
          resolve({ stdout: stdout ?? '', stderr: stderr ?? '', err });
        }
      );
    });

    const durationMs = Date.now() - startedAt;
    const combined = truncateTail([result.stdout, result.stderr].filter(Boolean).join('\n'));
    if (result.err) {
      return {
        ok: false,
        mode: effectiveMode,
        durationMs,
        command,
        output: combined || undefined,
        error: result.err.message || `graphify ${effectiveMode} failed`
      };
    }

    return {
      ok: true,
      mode: effectiveMode,
      durationMs,
      command,
      output: combined || undefined
    };
  } finally {
    inFlightRepos.delete(resolvedRepo);
  }
}

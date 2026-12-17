import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface ExecResult {
  stdout: string;
  stderr: string;
  error: Error | null;
}

export interface ExecOptions {
  timeoutMs: number;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  maxBuffer?: number;
  /** Decode output as UTF-16LE (what `wsl.exe --list` prints). */
  utf16?: boolean;
}

/** Runs a program without a shell. Never rejects: failures come back in `error`. */
export function execFileText(file: string, args: string[], options: ExecOptions): Promise<ExecResult> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      {
        cwd: options.cwd,
        env: options.env,
        timeout: options.timeoutMs,
        maxBuffer: options.maxBuffer ?? 4 * 1024 * 1024,
        windowsHide: true,
        encoding: 'buffer'
      },
      (error, stdout, stderr) =>
        resolve({ stdout: decode(stdout, options.utf16), stderr: decode(stderr, options.utf16), error })
    );
  });
}

function decode(output: Buffer | string | undefined, utf16?: boolean): string {
  if (!output) return '';
  if (typeof output === 'string') return output;
  return utf16 ? output.toString('utf16le').replace(/\0/g, '') : output.toString('utf8');
}

/**
 * First `name` that exists in `dirs`, as an absolute path. Only absolute directories count, so a
 * relative PATH entry or the current directory can never supply the program.
 */
export function findExecutable(name: string, dirs: string[]): string | null {
  for (const dir of dirs) {
    if (!dir || !path.isAbsolute(dir)) continue;
    const full = path.join(dir, name);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

export function pathDirs(): string[] {
  return (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
}

/** Absolute path of `wsl.exe` on Windows, or null. */
export function resolveWslExe(): string | null {
  if (process.platform !== 'win32') return null;
  const systemRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows';
  return findExecutable('wsl.exe', [path.join(systemRoot, 'System32'), ...pathDirs()]);
}

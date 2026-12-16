// Issue #3: workspaces that live in a WSL (or SSH) runtime.
//
// Orca's `workspace.list` rows carry `hostId` (`local`, `ssh:…`, `runtime:…`) next to `path`.
// For a WSL runtime the path is the Linux path inside the distro (e.g. `/home/u/repo`), which
// the worker (running on the Windows host) can only reach through the `\\wsl.localhost\<distro>`
// UNC share. For an SSH host there is no file system path the worker can read at all.
//
// These tests pin the contract of a core helper the worker must use before touching the disk:
//
//   resolveWorkspaceFsPath(workspacePath, hostId, platform = process.platform): string | null
//
// - returns a path the worker's `fs` can read, or
// - returns null when the workspace lives on a host the worker cannot reach (SSH, or a WSL
//   runtime when the worker does not run on Windows and the path is not already reachable).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as core from '../src/index.js';

type Resolver = (workspacePath: string, hostId: string | null, platform?: NodeJS.Platform) => string | null;

function resolver(): Resolver {
  const fn = (core as Record<string, unknown>).resolveWorkspaceFsPath;
  expect(typeof fn, 'core must export resolveWorkspaceFsPath(workspacePath, hostId, platform)').toBe(
    'function'
  );
  return fn as Resolver;
}

describe('resolveWorkspaceFsPath (issue #3: WSL / SSH runtimes)', () => {
  it('leaves local and host-less workspace paths unchanged', () => {
    const resolve = resolver();
    expect(resolve('/Users/me/repo', 'local', 'darwin')).toBe('/Users/me/repo');
    expect(resolve('C:\\code\\repo', 'local', 'win32')).toBe('C:\\code\\repo');
    expect(resolve('/home/me/repo', null, 'linux')).toBe('/home/me/repo');
  });

  it('maps a WSL runtime workspace path to the \\\\wsl.localhost UNC share on a Windows host', () => {
    const resolve = resolver();
    const mapped = resolve('/home/u/repo', 'runtime:wsl%3Adebian', 'win32');
    expect(mapped).not.toBeNull();
    // Distro share names are case-insensitive on Windows; the hostId carries it lowercased.
    expect(mapped!.toLowerCase()).toBe('\\\\wsl.localhost\\debian\\home\\u\\repo');
  });

  it('decodes the distro name from the runtime hostId (e.g. Ubuntu-22.04)', () => {
    const resolve = resolver();
    const mapped = resolve('/srv/app', 'runtime:wsl%3AUbuntu-22.04', 'win32');
    expect(mapped).toBe('\\\\wsl.localhost\\Ubuntu-22.04\\srv\\app');
  });

  it('keeps a WSL path that is already a UNC path (\\\\wsl.localhost or \\\\wsl$)', () => {
    const resolve = resolver();
    expect(resolve('\\\\wsl.localhost\\Debian\\home\\u\\repo', 'runtime:wsl%3Adebian', 'win32')).toBe(
      '\\\\wsl.localhost\\Debian\\home\\u\\repo'
    );
    expect(resolve('\\\\wsl$\\Debian\\home\\u\\repo', 'runtime:wsl%3Adebian', 'win32')).toBe(
      '\\\\wsl$\\Debian\\home\\u\\repo'
    );
  });

  it('returns null for an SSH workspace: the worker has no file system path to it', () => {
    const resolve = resolver();
    expect(resolve('/home/u/repo', 'ssh:devbox', 'win32')).toBeNull();
    expect(resolve('/home/u/repo', 'ssh:devbox', 'darwin')).toBeNull();
  });

  it('feeds a resolved path into the existing graph lookup (local runtime round-trip)', () => {
    const resolve = resolver();
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-remote-'));
    try {
      fs.mkdirSync(path.join(temp, 'graphify-out'), { recursive: true });
      fs.writeFileSync(
        path.join(temp, 'graphify-out', 'graph.json'),
        JSON.stringify({ nodes: [{ id: 'a', label: 'a', community: '0', file_type: 'code' }], links: [] }),
        'utf8'
      );
      const fsPath = resolve(temp, 'local', process.platform);
      expect(fsPath).toBe(temp);
      const loaded = core.loadGraphifyFromDir(fsPath!, 'graphify-out/graph.json');
      expect(loaded.error).toBeUndefined();
      expect(loaded.rawGraph?.nodes.length).toBe(1);
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
});

// Guard for symptom (c): nothing in the manifest's custom editor contribution excludes remote or
// UNC paths. Orca matches `filenames` against the lowercased last path segment, splitting on both
// `/` and `\` (see Orca's shared/plugins/contributions/plugin-file-type.js `fileTypeOfPath`).
// The missing "Open With" entry in a WSL workspace is decided by Orca, not by this manifest.
describe('orca-plugin.json custom editor matches remote graph.json paths', () => {
  const manifestPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../orca-plugin.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    contributes: {
      customEditors: Array<{ id: string; filenames?: string[]; extensions?: string[]; contentKind?: string }>;
    };
  };
  const editor = manifest.contributes.customEditors.find((item) => item.id === 'graphify-canvas');

  function orcaMatches(filePath: string): boolean {
    const name = (filePath.split(/[\\/]/).at(-1) ?? '').toLowerCase();
    const byName = (editor?.filenames ?? []).some((f) => f.toLowerCase() === name);
    const byExt = (editor?.extensions ?? []).some((ext) => name.endsWith(ext.toLowerCase()));
    return byName || byExt;
  }

  it.each([
    '\\\\wsl.localhost\\Debian\\home\\u\\repo\\graphify-out\\graph.json',
    '\\\\wsl$\\Debian\\home\\u\\repo\\graphify-out\\graph.json',
    '/home/u/repo/graphify-out/graph.json',
    'C:\\code\\repo\\graphify-out\\graph.json',
    'graphify-out/graph.json'
  ])('matches %s', (filePath) => {
    expect(editor).toBeDefined();
    expect(orcaMatches(filePath)).toBe(true);
  });

  it('asks for text documents (no bytes contentKind that would change what document.get returns)', () => {
    expect(editor?.contentKind === undefined || editor?.contentKind === 'text').toBe(true);
  });
});

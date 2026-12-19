// Issue #3 follow-up: recover a WSL workspace's path from its id.
//
// On Orca 1.4.287+ with all projects in a WSL distro, `workspace.list` and `project.list` come back
// empty, but `workspace.readContext` still names the focused workspace with an id of the form
// `<repoId>::<absolute POSIX path>` (stablyai/orca#30852). `readContext` has no hostId, path or
// distro field (its typed result is `{ workspaceId?, branch, displayName, terminals }`), so the
// distro has to come from somewhere else:
//
//   1. a known hostId (`runtime:wsl%3A<distro>`), e.g. from a `project.list` row whose id is the
//      `<repoId>` prefix, or
//   2. probing the distros under `\\wsl.localhost\` and accepting the path only when exactly one
//      distro has `<path>/<graphPath>`.
//
// Contract pinned here (exported from @graphify-studio/core):
//
//   parseWorkspaceIdPath(workspaceId: string): string | null
//     The absolute POSIX path after the first `::`, or null.
//
//   resolveWorkspaceIdFsPath(
//     workspaceId: string,
//     hostId: string | null,          // hostId known for the workspace/project, null when unknown
//     relativeGraphPath: string,
//     probe?: {
//       platform?: NodeJS.Platform;        // default process.platform
//       listDistros?: () => MaybePromise<Array<string | { distro: string; root: string }>>;
//                                          // default: one shared createWslDistroLister()
//       distroRoot?: (distro: string, root: string) => string;   // default: root + distro
//       exists?: (fsPath: string) => MaybePromise<boolean>;      // default: async fs check
//       timeoutMs?: number;                // bound for the whole call
//     }
//   ): Promise<{ workspacePath: string; fsPath: string; distro: string; hasGraph: boolean } | null>
//     workspacePath is the POSIX path from the id; fsPath is the reachable directory
//     (distroRoot + path segments). Null whenever anything is missing or ambiguous.
//     `root` is the share the distro was listed under; a plain string means `\\wsl.localhost\`.
//
//   createWslDistroLister(options?: {
//     readdir?: (root: string) => Promise<Array<{ name: string; isFile(): boolean }>>;
//                                          // default: fs.promises.readdir(root, { withFileTypes: true })
//     timeoutMs?: number;                  // default at most 2000, for both shares together
//     ttlMs?: number;                      // how long a listing (also an empty one) is reused
//   }): () => Promise<Array<{ distro: string; root: string }>>
//     Reads `\\wsl.localhost\`, then `\\wsl$\` if that fails. Never rejects: errors and timeouts
//     give []. The returned function owns the cache and shares a listing that is in flight.
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as core from '../src/index.js';

type MaybePromise<T> = T | Promise<T>;
type ListedDistro = { distro: string; root: string };
type Parse = (workspaceId: string) => string | null;
type Probe = {
  platform?: NodeJS.Platform;
  listDistros?: () => MaybePromise<Array<string | ListedDistro>>;
  distroRoot?: (distro: string, root: string) => string;
  exists?: (fsPath: string) => MaybePromise<boolean>;
  timeoutMs?: number;
};
type Resolve = (
  workspaceId: string,
  hostId: string | null,
  relativeGraphPath: string,
  probe?: Probe
) => Promise<{ workspacePath: string; fsPath: string; distro: string; hasGraph: boolean } | null>;
type ShareEntry = { name: string; isFile(): boolean };
type CreateLister = (options?: {
  readdir?: (root: string) => Promise<ShareEntry[]>;
  timeoutMs?: number;
  ttlMs?: number;
  listFallback?: () => Promise<ListedDistro[]>;
}) => () => Promise<ListedDistro[]>;

function exported<T>(name: string): T {
  const fn = (core as Record<string, unknown>)[name];
  expect(typeof fn, `core must export ${name}`).toBe('function');
  return fn as T;
}

const GRAPH = 'graphify-out/graph.json';
const ID = '6f1c2a9e-1111-4c1b-9b7a-2f0d5e3c4a10::/home/nagel/Projects_WSL/repo';

/** exists() stub that answers true only for the listed UNC graph files (case-insensitive). */
function existsOnly(...files: string[]): (fsPath: string) => boolean {
  const wanted = new Set(files.map((file) => file.toLowerCase()));
  return (fsPath) => wanted.has(fsPath.replace(/\//g, '\\').toLowerCase());
}

function uncGraph(distro: string, posixPath: string): string {
  const rest = posixPath.split('/').filter(Boolean).join('\\');
  return `\\\\wsl.localhost\\${distro}\\${rest}\\graphify-out\\graph.json`;
}

describe('parseWorkspaceIdPath (issue #3 workspace-id fallback)', () => {
  it('returns the absolute POSIX path of a `<repoId>::<path>` id', () => {
    const parse = exported<Parse>('parseWorkspaceIdPath');
    expect(parse(ID)).toBe('/home/nagel/Projects_WSL/repo');
    expect(parse('repo-1::/srv/app')).toBe('/srv/app');
  });

  it('rejects Windows-style paths after `::`', () => {
    const parse = exported<Parse>('parseWorkspaceIdPath');
    expect(parse('repo-1::C:\\Users\\me\\repo')).toBeNull();
    expect(parse('repo-1::C:/Users/me/repo')).toBeNull();
    expect(parse('repo-1::\\\\wsl.localhost\\Debian\\home\\u\\repo')).toBeNull();
  });

  it('rejects ids without `::`', () => {
    const parse = exported<Parse>('parseWorkspaceIdPath');
    expect(parse('wsl-ws')).toBeNull();
    expect(parse('/home/u/repo')).toBeNull();
    expect(parse('identity:wt2:local:7c78ec0e-0277-4bc7-ab60-dcbbc162111d')).toBeNull();
    expect(parse('')).toBeNull();
  });

  it('rejects relative, empty, UNC-style and traversal paths, and an empty repoId', () => {
    const parse = exported<Parse>('parseWorkspaceIdPath');
    expect(parse('repo-1::home/u/repo')).toBeNull();
    expect(parse('repo-1::./repo')).toBeNull();
    expect(parse('repo-1::')).toBeNull();
    expect(parse('repo-1:://server/share')).toBeNull();
    expect(parse('repo-1::/home/u/../../etc')).toBeNull();
    expect(parse('::/home/u/repo')).toBeNull();
  });

  it('splits on the first `::` only, so a later `::` stays part of the path', () => {
    const parse = exported<Parse>('parseWorkspaceIdPath');
    expect(parse('repo-1::/home/u/a::b')).toBe('/home/u/a::b');
    expect(parse('repo-1::relative::/home/u/repo')).toBeNull();
  });
});

describe('resolveWorkspaceIdFsPath (issue #3 workspace-id fallback)', () => {
  it('maps the path to \\\\wsl.localhost\\<distro> on win32 when the hostId names the distro', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const result = await resolve(ID, 'runtime:wsl%3Adebian', GRAPH, {
      platform: 'win32',
      listDistros: () => {
        throw new Error('must not probe distros when the hostId names one');
      },
      exists: existsOnly(uncGraph('debian', '/home/nagel/Projects_WSL/repo'))
    });
    expect(result).toEqual({
      workspacePath: '/home/nagel/Projects_WSL/repo',
      fsPath: '\\\\wsl.localhost\\debian\\home\\nagel\\Projects_WSL\\repo',
      distro: 'debian',
      hasGraph: true
    });
  });

  it('uses the only probed distro that has the graph when the distro is unknown', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const result = await resolve(ID, null, GRAPH, {
      platform: 'win32',
      listDistros: () => ['Ubuntu-22.04', 'Debian', 'docker-desktop'],
      exists: existsOnly(uncGraph('Debian', '/home/nagel/Projects_WSL/repo'))
    });
    expect(result?.distro).toBe('Debian');
    expect(result?.fsPath).toBe('\\\\wsl.localhost\\Debian\\home\\nagel\\Projects_WSL\\repo');
  });

  it('returns null when the distro is unknown and no distro can be listed', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    expect(
      await resolve(ID, null, GRAPH, { platform: 'win32', listDistros: () => [], exists: () => true })
    ).toBeNull();
    expect(
      await resolve(ID, null, GRAPH, {
        platform: 'win32',
        listDistros: () => {
          throw new Error('EACCES \\\\wsl.localhost\\');
        },
        exists: () => true
      })
    ).toBeNull();
  });

  it('returns null when more than one distro has the path (ambiguous)', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const result = await resolve(ID, null, GRAPH, {
      platform: 'win32',
      listDistros: () => ['Debian', 'Ubuntu'],
      exists: existsOnly(
        uncGraph('Debian', '/home/nagel/Projects_WSL/repo'),
        uncGraph('Ubuntu', '/home/nagel/Projects_WSL/repo')
      )
    });
    expect(result).toBeNull();
  });

  it('finds the folder before a first scan, for a named distro and for the only distro that has it', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const folder = (distro: string) => `\\\\wsl.localhost\\${distro}\\home\\nagel\\Projects_WSL\\repo`;
    expect(
      await resolve(ID, 'runtime:wsl%3Adebian', GRAPH, { platform: 'win32', exists: existsOnly(folder('debian')) })
    ).toMatchObject({ distro: 'debian', fsPath: folder('debian'), hasGraph: false });

    const listDistros = () => ['Debian', 'Ubuntu'];
    expect(
      await resolve(ID, null, GRAPH, { platform: 'win32', listDistros, exists: existsOnly(folder('Debian')) })
    ).toMatchObject({ distro: 'Debian', hasGraph: false });
    expect(
      await resolve(ID, null, GRAPH, {
        platform: 'win32',
        listDistros,
        exists: existsOnly(folder('Debian'), folder('Ubuntu'))
      }),
      'two distros with the folder and no graph are ambiguous'
    ).toBeNull();
    expect(
      await resolve(ID, null, GRAPH, {
        platform: 'win32',
        listDistros,
        exists: existsOnly(folder('Debian'), folder('Ubuntu'), uncGraph('Ubuntu', '/home/nagel/Projects_WSL/repo'))
      }),
      'a distro with the graph wins over one with only the folder'
    ).toMatchObject({ distro: 'Ubuntu', hasGraph: true });
  });

  it('returns null when neither the graph nor the folder is reachable in the distro', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    expect(
      await resolve(ID, 'runtime:wsl%3Adebian', GRAPH, { platform: 'win32', exists: () => false })
    ).toBeNull();
    expect(
      await resolve(ID, null, GRAPH, { platform: 'win32', listDistros: () => ['Debian'], exists: () => false })
    ).toBeNull();
  });

  it('never resolves an SSH, local or non-WSL runtime hostId', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const probe: Probe = { platform: 'win32', listDistros: () => ['Debian'], exists: () => true };
    expect(await resolve(ID, 'ssh:devbox', GRAPH, probe)).toBeNull();
    expect(await resolve(ID, 'ssh%3Adevbox', GRAPH, probe)).toBeNull();
    expect(await resolve(ID, 'local', GRAPH, probe)).toBeNull();
    expect(await resolve(ID, 'runtime:env-1234', GRAPH, probe)).toBeNull();
  });

  it('does nothing off win32, even when the derived path exists locally', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    for (const platform of ['darwin', 'linux'] as const) {
      expect(
        await resolve(ID, 'runtime:wsl%3Adebian', GRAPH, { platform, listDistros: () => ['debian'], exists: () => true })
      ).toBeNull();
      expect(await resolve(ID, null, GRAPH, { platform, listDistros: () => ['debian'], exists: () => true })).toBeNull();
    }
  });

  it('returns null for ids it cannot parse', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const probe: Probe = { platform: 'win32', listDistros: () => ['Debian'], exists: () => true };
    expect(await resolve('wsl-ws', null, GRAPH, probe)).toBeNull();
    expect(await resolve('repo-1::C:\\code\\repo', null, GRAPH, probe)).toBeNull();
    expect(await resolve('repo-1::home/u/repo', null, GRAPH, probe)).toBeNull();
  });

  it('builds fsPath from distroRoot when one is given', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const root = path.join('/tmp', 'fake-wsl', 'debian');
    const expected = path.join(root, 'home', 'nagel', 'Projects_WSL', 'repo');
    const result = await resolve(ID, null, GRAPH, {
      platform: 'win32',
      listDistros: () => ['debian'],
      distroRoot: () => root,
      exists: (fsPath) => path.normalize(fsPath) === path.join(expected, 'graphify-out', 'graph.json')
    });
    expect(result?.fsPath).toBe(expected);
  });
});

const LOCALHOST = '\\\\wsl.localhost\\';
const LEGACY = '\\\\wsl$\\';

const never = <T>(): Promise<T> => new Promise<T>(() => {});
const dirs = (...names: string[]): ShareEntry[] => names.map((name) => ({ name, isFile: () => false }));

/** Fails instead of hanging the suite when a call is not bounded by its own timeout. */
async function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`not settled within ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

describe('createWslDistroLister (issue #3 bounded, cached share listing)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists the distros under \\\\wsl.localhost\\ and does not read \\\\wsl$\\ when that works', async () => {
    const create = exported<CreateLister>('createWslDistroLister');
    const readdir = vi.fn(async (_root: string) => [
      ...dirs('Debian', 'Ubuntu-22.04'),
      { name: 'desktop.ini', isFile: () => true }
    ]);
    expect(await create({ readdir })()).toEqual([
      { distro: 'Debian', root: LOCALHOST },
      { distro: 'Ubuntu-22.04', root: LOCALHOST }
    ]);
    expect(readdir.mock.calls.map(([root]) => root)).toEqual([LOCALHOST]);
  });

  it('falls back to \\\\wsl$\\ when \\\\wsl.localhost\\ cannot be read, and reports that root', async () => {
    const create = exported<CreateLister>('createWslDistroLister');
    const readdir = vi.fn(async (root: string) => {
      if (root === LOCALHOST) throw new Error('ENOENT');
      return dirs('Debian');
    });
    expect(await create({ readdir })()).toEqual([{ distro: 'Debian', root: LEGACY }]);
    expect(readdir.mock.calls.map(([root]) => root)).toEqual([LOCALHOST, LEGACY]);
  });

  it('gives [] when both shares fail and the fallback finds nothing', async () => {
    const create = exported<CreateLister>('createWslDistroLister');
    const readdir = vi.fn(async (_root: string): Promise<ShareEntry[]> => {
      throw new Error('ENOENT');
    });
    const listFallback = vi.fn(async () => []);
    expect(await create({ readdir, listFallback })()).toEqual([]);
    expect(readdir.mock.calls.map(([root]) => root)).toEqual([LOCALHOST, LEGACY]);
    expect(listFallback).toHaveBeenCalledTimes(1);
  });

  // Node can't list a bare UNC root (readdir of \\wsl.localhost\ resolves to C:\wsl.localhost\),
  // so on real Windows both shares fail and only the wsl.exe fallback finds the distros.
  it('uses the fallback listing when both shares fail', async () => {
    const create = exported<CreateLister>('createWslDistroLister');
    const readdir = vi.fn(async (_root: string): Promise<ShareEntry[]> => {
      throw new Error('ENOENT');
    });
    const listFallback = vi.fn(async () => [{ distro: 'Debian', root: LOCALHOST }]);
    expect(await create({ readdir, listFallback })()).toEqual([{ distro: 'Debian', root: LOCALHOST }]);
  });

  it('does not call the fallback when a share can be listed', async () => {
    const create = exported<CreateLister>('createWslDistroLister');
    const readdir = vi.fn(async (): Promise<ShareEntry[]> => []);
    const listFallback = vi.fn(async () => [{ distro: 'Debian', root: LOCALHOST }]);
    expect(await create({ readdir, listFallback })()).toEqual([]);
    expect(listFallback).not.toHaveBeenCalled();
  });

  it('gives [] within the default bound of at most 2000 ms when the shares hang', async () => {
    const create = exported<CreateLister>('createWslDistroLister');
    vi.useFakeTimers();
    const settled = vi.fn();
    void create({ readdir: () => never() })().then(settled);
    await vi.advanceTimersByTimeAsync(2000);
    expect(settled).toHaveBeenCalledWith([]);
  });

  it('reuses a listing, shares one in flight, and reads again after ttlMs', async () => {
    const create = exported<CreateLister>('createWslDistroLister');
    vi.useFakeTimers();
    const readdir = vi.fn(async (_root: string) => dirs('Debian'));
    const list = create({ readdir, ttlMs: 10_000 });
    const [first, second] = await Promise.all([list(), list()]);
    expect(second).toEqual(first);
    expect(await list()).toEqual(first);
    expect(readdir).toHaveBeenCalledTimes(1);

    readdir.mockResolvedValue(dirs('Debian', 'Ubuntu'));
    await vi.advanceTimersByTimeAsync(10_001);
    expect((await list()).map((item) => item.distro)).toEqual(['Debian', 'Ubuntu']);
    expect(readdir).toHaveBeenCalledTimes(2);
  });

  it('shares a listing that timed out instead of starting more hanging reads', async () => {
    const create = exported<CreateLister>('createWslDistroLister');
    const readdir = vi.fn((_root: string) => never<ShareEntry[]>());
    const list = create({ readdir, timeoutMs: 30, ttlMs: 60_000 });
    expect(await within(1000, list())).toEqual([]);
    const reads = readdir.mock.calls.length;
    expect(await within(1000, list())).toEqual([]);
    expect(readdir).toHaveBeenCalledTimes(reads);
  });

  it('does not cache [] from a timeout, and caches the listing once it arrives late', async () => {
    const create = exported<CreateLister>('createWslDistroLister');
    let finish: (entries: ShareEntry[]) => void = () => {};
    const readdir = vi.fn((_root: string) => new Promise<ShareEntry[]>((resolve) => (finish = resolve)));
    const list = create({ readdir, timeoutMs: 30, ttlMs: 60_000 });
    expect(await within(1000, list())).toEqual([]);
    finish(dirs('Debian'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await within(1000, list())).toEqual([{ distro: 'Debian', root: LOCALHOST }]);
    expect(readdir).toHaveBeenCalledTimes(1);
  });
});

describe('resolveWorkspaceIdFsPath review findings (issue #3)', () => {
  it('resolves under \\\\wsl$\\ when the distro was listed there', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const fsPath = '\\\\wsl$\\Debian\\home\\nagel\\Projects_WSL\\repo';
    const result = await resolve(ID, null, GRAPH, {
      platform: 'win32',
      listDistros: async () => [{ distro: 'Debian', root: LEGACY }],
      exists: existsOnly(`${fsPath}\\graphify-out\\graph.json`)
    });
    expect(result).toEqual({ workspacePath: '/home/nagel/Projects_WSL/repo', fsPath, distro: 'Debian', hasGraph: true });
  });

  it('returns null within timeoutMs when the distro listing never settles', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const listDistros = vi.fn(() => never<ListedDistro[]>());
    const pending = resolve(ID, null, GRAPH, { platform: 'win32', listDistros, exists: () => true, timeoutMs: 30 });
    expect(pending, 'resolveWorkspaceIdFsPath must be async').toBeInstanceOf(Promise);
    expect(await within(1000, pending)).toBeNull();
    expect(listDistros).toHaveBeenCalledTimes(1);
  });

  it('returns null within timeoutMs when the graph check never settles', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const named = resolve(ID, 'runtime:wsl%3Adebian', GRAPH, {
      platform: 'win32',
      exists: () => never<boolean>(),
      timeoutMs: 30
    });
    expect(await within(1000, Promise.resolve(named))).toBeNull();
  });

  it('returns null when one distro matches but another never answers (uniqueness unknown)', async () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const result = resolve(ID, null, GRAPH, {
      platform: 'win32',
      listDistros: () => ['Debian', 'Ubuntu'],
      exists: (fsPath) => (fsPath.includes('Debian') ? true : never<boolean>()),
      timeoutMs: 30
    });
    expect(await within(1000, Promise.resolve(result))).toBeNull();
  });
});

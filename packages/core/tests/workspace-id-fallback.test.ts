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
//       platform?: NodeJS.Platform;               // default process.platform
//       listDistros?: () => string[];             // default: entries of \\wsl.localhost\ (errors -> [])
//       distroRoot?: (distro: string) => string;  // default: `\\wsl.localhost\<distro>`
//       exists?: (fsPath: string) => boolean;     // default: fs.existsSync
//     }
//   ): { workspacePath: string; fsPath: string; distro: string } | null
//     workspacePath is the POSIX path from the id; fsPath is the reachable directory
//     (distroRoot + path segments). Null whenever anything is missing or ambiguous.
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as core from '../src/index.js';

type Parse = (workspaceId: string) => string | null;
type Probe = {
  platform?: NodeJS.Platform;
  listDistros?: () => string[];
  distroRoot?: (distro: string) => string;
  exists?: (fsPath: string) => boolean;
};
type Resolve = (
  workspaceId: string,
  hostId: string | null,
  relativeGraphPath: string,
  probe?: Probe
) => { workspacePath: string; fsPath: string; distro: string } | null;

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
  it('maps the path to \\\\wsl.localhost\\<distro> on win32 when the hostId names the distro', () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const result = resolve(ID, 'runtime:wsl%3Adebian', GRAPH, {
      platform: 'win32',
      listDistros: () => {
        throw new Error('must not probe distros when the hostId names one');
      },
      exists: existsOnly(uncGraph('debian', '/home/nagel/Projects_WSL/repo'))
    });
    expect(result).toEqual({
      workspacePath: '/home/nagel/Projects_WSL/repo',
      fsPath: '\\\\wsl.localhost\\debian\\home\\nagel\\Projects_WSL\\repo',
      distro: 'debian'
    });
  });

  it('uses the only probed distro that has the graph when the distro is unknown', () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const result = resolve(ID, null, GRAPH, {
      platform: 'win32',
      listDistros: () => ['Ubuntu-22.04', 'Debian', 'docker-desktop'],
      exists: existsOnly(uncGraph('Debian', '/home/nagel/Projects_WSL/repo'))
    });
    expect(result?.distro).toBe('Debian');
    expect(result?.fsPath).toBe('\\\\wsl.localhost\\Debian\\home\\nagel\\Projects_WSL\\repo');
  });

  it('returns null when the distro is unknown and no distro can be listed', () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    expect(
      resolve(ID, null, GRAPH, { platform: 'win32', listDistros: () => [], exists: () => true })
    ).toBeNull();
    expect(
      resolve(ID, null, GRAPH, {
        platform: 'win32',
        listDistros: () => {
          throw new Error('EACCES \\\\wsl.localhost\\');
        },
        exists: () => true
      })
    ).toBeNull();
  });

  it('returns null when more than one distro has the path (ambiguous)', () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const result = resolve(ID, null, GRAPH, {
      platform: 'win32',
      listDistros: () => ['Debian', 'Ubuntu'],
      exists: existsOnly(
        uncGraph('Debian', '/home/nagel/Projects_WSL/repo'),
        uncGraph('Ubuntu', '/home/nagel/Projects_WSL/repo')
      )
    });
    expect(result).toBeNull();
  });

  it('returns null when the graph is not reachable in the distro', () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    expect(
      resolve(ID, 'runtime:wsl%3Adebian', GRAPH, { platform: 'win32', exists: () => false })
    ).toBeNull();
    expect(
      resolve(ID, null, GRAPH, { platform: 'win32', listDistros: () => ['Debian'], exists: () => false })
    ).toBeNull();
  });

  it('never resolves an SSH, local or non-WSL runtime hostId', () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const probe: Probe = { platform: 'win32', listDistros: () => ['Debian'], exists: () => true };
    expect(resolve(ID, 'ssh:devbox', GRAPH, probe)).toBeNull();
    expect(resolve(ID, 'ssh%3Adevbox', GRAPH, probe)).toBeNull();
    expect(resolve(ID, 'local', GRAPH, probe)).toBeNull();
    expect(resolve(ID, 'runtime:env-1234', GRAPH, probe)).toBeNull();
  });

  it('does nothing off win32, even when the derived path exists locally', () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    for (const platform of ['darwin', 'linux'] as const) {
      expect(
        resolve(ID, 'runtime:wsl%3Adebian', GRAPH, { platform, listDistros: () => ['debian'], exists: () => true })
      ).toBeNull();
      expect(resolve(ID, null, GRAPH, { platform, listDistros: () => ['debian'], exists: () => true })).toBeNull();
    }
  });

  it('returns null for ids it cannot parse', () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const probe: Probe = { platform: 'win32', listDistros: () => ['Debian'], exists: () => true };
    expect(resolve('wsl-ws', null, GRAPH, probe)).toBeNull();
    expect(resolve('repo-1::C:\\code\\repo', null, GRAPH, probe)).toBeNull();
    expect(resolve('repo-1::home/u/repo', null, GRAPH, probe)).toBeNull();
  });

  it('builds fsPath from distroRoot when one is given', () => {
    const resolve = exported<Resolve>('resolveWorkspaceIdFsPath');
    const root = path.join('/tmp', 'fake-wsl', 'debian');
    const expected = path.join(root, 'home', 'nagel', 'Projects_WSL', 'repo');
    const result = resolve(ID, null, GRAPH, {
      platform: 'win32',
      listDistros: () => ['debian'],
      distroRoot: () => root,
      exists: (fsPath) => path.normalize(fsPath) === path.join(expected, 'graphify-out', 'graph.json')
    });
    expect(result?.fsPath).toBe(expected);
  });
});

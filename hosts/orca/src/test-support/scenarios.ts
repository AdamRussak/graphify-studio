// Mock workspaces for the issue #3 scenario tests. Everything lives in temp directories: no real
// `\\wsl` share and no network. S8 (editor with an empty document) is a UI scenario, covered in
// packages/ui/tests/editor-document.test.tsx.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assert, mockHost } from 'orca/testing';
import * as worker from '../../dist/worker.mjs';

export const SAMPLE_GRAPH = {
  directed: true,
  graph: { schema_version: '1', graphify_version: '0.1.0' },
  nodes: [
    {
      id: 'alpha',
      label: 'alpha',
      community: 'core',
      file_type: 'code',
      source_file: 'src/alpha.ts',
      source_location: 'L10'
    },
    {
      id: 'beta',
      label: 'beta',
      community: 'core',
      file_type: 'code',
      source_file: 'src/beta.ts',
      source_location: 'L4'
    },
    {
      id: 'ext_dep',
      label: 'external_dep',
      community: 'core',
      file_type: 'concept',
      external: true
    }
  ],
  links: [
    { source: 'alpha', target: 'beta', relation: 'calls', confidence: 'EXTRACTED', weight: 1 },
    { source: 'alpha', target: 'ext_dep', relation: 'uses', confidence: 'INFERRED', weight: 1 }
  ]
};

/** Differs from SAMPLE_GRAPH in node count, so a test can tell which graph was loaded. */
export const ONE_NODE_GRAPH = {
  directed: true,
  graph: { schema_version: '1', graphify_version: '0.1.0' },
  nodes: [{ id: 'only', label: 'only', community: 'core', file_type: 'code', source_file: 'src/only.ts' }],
  links: []
};

export const LOCAL_ID = 'local-ws';
export const SSH_ID = 'ssh-ws';
export const MISSING_ID = 'not-listed-ws';
/** displayName of the focused workspace in workspace.readContext. */
export const FOCUSED_NAME = 'repo';
export const DERIVED_REPO_ID = '6f1c2a9e-1111-4c1b-9b7a-2f0d5e3c4a10';
export const DERIVED_PATH = '/home/nagel/Projects_WSL/repo';
/** Orca 1.4.287+ gives a WSL workspace the id `<repoId>::<absolute POSIX path>`. */
export const DERIVED_ID = `${DERIVED_REPO_ID}::${DERIVED_PATH}`;
export const WSL_LEGACY_SHARE = '\\\\wsl$\\';

export interface WslProbe {
  platform?: NodeJS.Platform;
  /** Used as is by the worker, not cached. Takes precedence over readdir. */
  listDistros?: () => string[] | Promise<string[]>;
  /** Builds one cached distro lister, kept until the probe changes. */
  readdir?: (root: string) => Promise<Array<{ name: string; isFile(): boolean }>>;
  /** `root` is the share the distro was listed under. */
  distroRoot?: (distro: string, root: string) => string;
  timeoutMs?: number;
}

function setWslProbe(probe: WslProbe | null): void {
  const fn = (worker as Record<string, unknown>).__setWslProbeForTests;
  assert.equal(typeof fn, 'function', 'worker must export __setWslProbeForTests(probe | null)');
  (fn as (probe: WslProbe | null) => void)(probe);
}

export type ScenarioId = 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6' | 'S7m' | 'S9' | 'S10';

/** Distro name to the graph at DERIVED_PATH inside it; null makes the directory without a graph. */
type Distros = Record<string, object | null>;

export interface ScenarioOptions {
  /** Id that workspace.readContext names as focused, or null for a context without a workspaceId. */
  focusedId?: string | null;
  /** Makes workspace.readContext return null: no workspace is focused. */
  noFocus?: boolean;
  /** Graph in `localDir`, or null for none. */
  localGraph?: object | null;
  /** Rows for workspace.list. */
  workspaces?: (localDir: string) => unknown[];
  projects?: unknown[];
  /** Makes project.list throw, always or for as long as the function returns true. */
  projectListFails?: boolean | (() => boolean);
  distros?: Distros;
  /** Distros under `\\wsl$\`, when that share must differ from `\\wsl.localhost\`. */
  legacyDistros?: Distros;
  /** Overrides for the WSL probe, or null for the worker's production defaults. */
  probe?: WslProbe | null;
}

export function workspaceRow(id: string, workspacePath: string, hostId: string) {
  return { id, kind: 'worktree', name: 'repo', path: workspacePath, branch: 'main', hostId };
}

export function derivedProject(hostId: string | null): unknown {
  return { id: DERIVED_REPO_ID, name: 'repo', kind: 'git', hostId, path: DERIVED_PATH };
}

const localRow = (localDir: string) => [workspaceRow(LOCAL_ID, localDir, 'local')];

const DEFAULTS: Record<ScenarioId, ScenarioOptions> = {
  S1: { focusedId: LOCAL_ID, localGraph: SAMPLE_GRAPH, workspaces: localRow, probe: null },
  S2: { focusedId: LOCAL_ID, localGraph: null, workspaces: localRow, probe: null },
  S3: {
    projects: [derivedProject('runtime:wsl%3Adebian')],
    distros: { debian: SAMPLE_GRAPH, ubuntu: ONE_NODE_GRAPH }
  },
  S4: { distros: { Debian: SAMPLE_GRAPH, Ubuntu: null } },
  S5: { distros: { debian: null } },
  S6: {
    focusedId: SSH_ID,
    workspaces: () => [workspaceRow(SSH_ID, '/home/u/repo', 'ssh:devbox')],
    probe: null
  },
  S7m: { focusedId: LOCAL_ID, localGraph: SAMPLE_GRAPH, workspaces: localRow, probe: null },
  S9: { probe: { readdir: () => new Promise(() => {}), timeoutMs: 50 } },
  S10: { distros: { debian: SAMPLE_GRAPH } }
};

function writeGraph(dir: string, graph: object | null | undefined): void {
  fs.mkdirSync(dir, { recursive: true });
  if (!graph) return;
  fs.mkdirSync(path.join(dir, 'graphify-out'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'graphify-out', 'graph.json'), JSON.stringify(graph), 'utf8');
}

function writeDistros(root: string, distros: Distros): void {
  for (const [distro, graph] of Object.entries(distros)) {
    writeGraph(path.join(root, distro, ...DERIVED_PATH.split('/').filter(Boolean)), graph);
  }
}

/** A graphify CLI that only writes `marker`. GRAPHIFY_BIN wins over PATH in the worker's lookup. */
function installFakeGraphify(binDir: string, marker: string): () => void {
  const windows = process.platform === 'win32';
  const script = path.join(binDir, windows ? 'graphify.cmd' : 'graphify');
  fs.mkdirSync(binDir, { recursive: true });
  fs.writeFileSync(
    script,
    windows ? `@echo off\r\necho ran> "${marker}"\r\n` : `#!/bin/sh\necho ran > "${marker}"\n`,
    'utf8'
  );
  fs.chmodSync(script, 0o755);
  const previous = process.env.GRAPHIFY_BIN;
  process.env.GRAPHIFY_BIN = script;
  return () => {
    if (previous === undefined) delete process.env.GRAPHIFY_BIN;
    else process.env.GRAPHIFY_BIN = previous;
  };
}

/**
 * Sets up scenario `id`; `opts` override its defaults one key at a time. Changes the worker's WSL
 * probe and GRAPHIFY_BIN for the whole process, so call `cleanup` before building the next one.
 */
export function buildScenario(id: ScenarioId, opts: ScenarioOptions = {}) {
  const config: ScenarioOptions = { ...DEFAULTS[id], ...opts };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `graphify-orca-${id}-`));
  const localDir = path.join(root, 'local');
  const distroRoot = path.join(root, 'wsl.localhost');
  const legacyRoot = config.legacyDistros ? path.join(root, 'wsl-legacy') : distroRoot;
  const marker = path.join(root, 'graphify-ran');
  writeGraph(localDir, config.localGraph);
  writeDistros(distroRoot, config.distros ?? {});
  if (config.legacyDistros) writeDistros(legacyRoot, config.legacyDistros);

  const readContext = () =>
    config.noFocus
      ? null
      : {
          ...(config.focusedId === null ? {} : { workspaceId: config.focusedId ?? DERIVED_ID }),
          branch: 'main',
          displayName: FOCUSED_NAME,
          terminals: []
        };
  const results = {
    'workspace.readContext': readContext,
    'workspace.list': () => ({ workspaces: config.workspaces?.(localDir) ?? [], truncated: false }),
    'project.list': () => {
      const { projectListFails: fails } = config;
      if (typeof fails === 'function' ? fails() : fails) throw new Error('project.list failed');
      return { projects: config.projects ?? [], truncated: false };
    },
    'statusBar.update': () => ({ ok: true }),
    'editor.open': () => ({ opened: true }),
    'agents.list': () => ({ agents: [] }),
    'terminal.list': () => ({ terminals: [], truncated: false }),
    'agent.launch': () => ({ terminalId: 'term-launched' })
  };

  if (config.probe === null) {
    setWslProbe(null);
  } else {
    setWslProbe({
      platform: 'win32',
      ...(config.probe?.readdir ? {} : { listDistros: () => Object.keys(config.distros ?? {}) }),
      distroRoot: (distro, share) => path.join(share === WSL_LEGACY_SHARE ? legacyRoot : distroRoot, distro),
      ...config.probe
    });
  }
  const restoreGraphify = installFakeGraphify(path.join(root, 'bin'), marker);

  return {
    results,
    host: mockHost({
      capabilities: [
        'workspace:read',
        'workspace:write',
        'storage:own',
        'settings:own',
        'agent:read',
        'terminal:send',
        'agent:launch'
      ],
      settings: { graphPath: 'graphify-out/graph.json', defaultLens: 'map' },
      results
    }),
    localDir,
    distroRoot,
    /** Moves the focus and returns the context that Orca sends with workspace.changed. */
    focus: (id: string) => {
      config.focusedId = id;
      return readContext();
    },
    /** True once the fake graphify CLI has been spawned. */
    graphifyRan: () => fs.existsSync(marker),
    cleanup: () => {
      restoreGraphify();
      setWslProbe(null);
      fs.rmSync(root, { recursive: true, force: true });
    }
  };
}

export type Scenario = ReturnType<typeof buildScenario>;

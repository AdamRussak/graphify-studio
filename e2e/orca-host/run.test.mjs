// Scenarios S1, S2 and S7 against a real headless Orca host and a paired remote runtime (issue #3).
// Headless `orca serve` has no focused workspace, so every request names its workspaceId.
// Local gate (macOS, desktop Orca, Docker), not CI: headless Orca on Linux has no plugin service. See docs/testing.md.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  addRepo,
  loadPlugin,
  pairRemote,
  request,
  startHost,
  startRemoteRuntime,
  teardown
} from './harness.mjs';

const PLUGIN_DIR = fileURLToPath(new URL('../../', import.meta.url));
const SETUP_TIMEOUT_MS = 10 * 60_000;
const TEARDOWN_TIMEOUT_MS = 2 * 60_000;

// Same shape as SAMPLE_GRAPH in hosts/orca/src/worker.test.ts.
const SAMPLE_GRAPH = {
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

const handles = [];
let tempRoot;
let host;
let pluginKey;
let withGraphPath;
let remoteRepoPath;
// The id form the plugin's workspace.list uses: identity:...
let localWithGraph;
let localNoGraph;
// The id form `orca worktree list` uses: <repoId>::<path>.
let remoteWorkspaceId;

function git(cwd, ...args) {
  execFileSync(
    'git',
    ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', '-c', 'commit.gpgsign=false', ...args],
    { cwd, stdio: 'pipe' }
  );
}

function createRepo(name, graph) {
  const dir = path.join(tempRoot, name);
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'alpha.ts'), 'export const alpha = 1;\n');
  if (graph) {
    fs.mkdirSync(path.join(dir, 'graphify-out'));
    fs.writeFileSync(path.join(dir, 'graphify-out', 'graph.json'), JSON.stringify(graph));
  }
  git(dir, 'init', '--quiet');
  git(dir, 'add', '.');
  git(dir, 'commit', '--quiet', '-m', 'fixture');
  return dir;
}

/** Starts both at once, and records each handle so after() stops it even when the other failed. */
async function startBoth() {
  const started = await Promise.allSettled([startHost(), startRemoteRuntime({ withGraph: true })]);
  for (const result of started) {
    if (result.status === 'fulfilled') handles.push(result.value);
  }
  const failed = started.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
  return started.map((result) => result.value);
}

before(
  async () => {
    // realpath: the OS temp directory may be a symlink, and Orca reports resolved paths.
    tempRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-e2e-')));
    withGraphPath = createRepo('with-graph', SAMPLE_GRAPH);
    const noGraphPath = createRepo('no-graph', null);

    const [startedHost, remote] = await startBoth();
    host = startedHost;
    remoteRepoPath = remote.repoPath;
    assert.equal(
      fs.existsSync(remote.repoPath),
      false,
      `the remote repo path ${remote.repoPath} must not exist on this machine`
    );

    const environment = await pairRemote(host, remote, 'e2e-remote');
    localWithGraph = (await addRepo(host, { path: withGraphPath })).listedWorkspaceId;
    localNoGraph = (await addRepo(host, { path: noGraphPath })).listedWorkspaceId;
    remoteWorkspaceId = (
      await addRepo(host, { path: remote.repoPath, environment: environment.environmentId })
    ).workspaceId;
    ({ pluginKey } = await loadPlugin(host, PLUGIN_DIR));
  },
  { timeout: SETUP_TIMEOUT_MS }
);

after(
  async () => {
    try {
      await teardown(...handles);
    } finally {
      if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  },
  { timeout: TEARDOWN_TIMEOUT_MS }
);

test('S1: a local workspace with a graph loads', async () => {
  const summary = await request(host, pluginKey, 'graph.summary', { workspaceId: localWithGraph });
  assert.equal(summary.loaded, true, `expected a loaded graph, got error: ${summary.error}`);
  assert.equal(summary.workspaceId, localWithGraph);
  assert.equal(summary.stats.nodes, SAMPLE_GRAPH.nodes.length);
});

test('S2: a local workspace without a graph says to run graphify extract', async () => {
  const summary = await request(host, pluginKey, 'graph.summary', { workspaceId: localNoGraph });
  assert.equal(summary.loaded, false);
  assert.equal(summary.workspaceId, localNoGraph);
  assert.match(String(summary.error), /graphify extract/);
});

// A headless worker cannot see paired runtimes: its project.list and workspace.list hold only local
// entries and it has no focused workspace, so it cannot tell that this id is remote. The "remote
// runtime" wording is covered by the S7m mock tests in hosts/orca/src/worker.test.ts.
test('S7: a workspace in a paired remote runtime is reported as not open, never as a local graph', async () => {
  const summary = await request(host, pluginKey, 'graph.summary', { workspaceId: remoteWorkspaceId });
  assert.equal(
    summary.loaded,
    false,
    `the remote workspace must not load a graph, got one for ${summary.workspaceId}`
  );
  assert.equal(summary.workspaceId, remoteWorkspaceId);
  assert.equal(summary.stats.nodes, 0);
  assert.equal(summary.error, `Workspace ${remoteWorkspaceId} is not open in this Orca window.`);
});

test('known-limitation: workspaces.list does not include the paired runtime workspace', async () => {
  const workspaces = await request(host, pluginKey, 'workspaces.list', {});
  // Without this, an empty list would pass the check below.
  assert.ok(
    workspaces.some((workspace) => workspace.id === localWithGraph && workspace.path === withGraphPath),
    'workspaces.list must include the local workspace'
  );
  // By path and project, not by id: the list uses another id form than remoteWorkspaceId. The name is
  // "<project> (<workspace>)", or only one of them.
  const project = path.posix.basename(remoteRepoPath);
  assert.deepEqual(
    workspaces.filter(
      ({ name, path: listedPath }) =>
        listedPath === remoteRepoPath || name === project || name.startsWith(`${project} (`)
    ),
    [],
    'Orca may now list workspaces from paired runtimes — revisit issue #3 (https://github.com/AdamRussak/graphify-studio/issues/3)'
  );
});

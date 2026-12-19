import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, mockHost, mountWorker, test } from 'orca/testing';
// The plugin test loader rejects bare specifiers other than "orca", so mount the esbuild bundle.
import { SERVER_INFO, handleMcpRequest } from '../dist/mcp.mjs';
import * as worker from '../dist/worker.mjs';
import {
  DERIVED_ID,
  DERIVED_PATH,
  DERIVED_REPO_ID,
  FOCUSED_NAME,
  LOCAL_ID,
  MISSING_ID,
  ONE_NODE_GRAPH,
  SAMPLE_GRAPH,
  SSH_ID,
  WSL_LEGACY_SHARE,
  buildScenario,
  derivedProject,
  installFakeWindowsCli,
  workspaceRow,
  writeGraph,
  type Scenario,
  type ScenarioOptions
} from './test-support/scenarios';

test('graphify studio worker serves the graph RPC surface', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-orca-'));
  const graphDir = path.join(temp, 'graphify-out');
  fs.mkdirSync(path.join(temp, 'src'), { recursive: true });
  fs.mkdirSync(graphDir, { recursive: true });
  fs.writeFileSync(path.join(graphDir, 'graph.json'), JSON.stringify(SAMPLE_GRAPH), 'utf8');
  fs.writeFileSync(path.join(temp, 'src', 'alpha.ts'), 'export const alpha = 1;\n', 'utf8');

  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write', 'storage:own', 'settings:own'],
    settings: { graphPath: 'graphify-out/graph.json', defaultLens: 'map' },
    results: {
      'workspace.readContext': () => ({
        workspaceId: 'ws1',
        branch: 'main',
        displayName: 'demo',
        terminals: []
      }),
      'workspace.list': () => ({
        workspaces: [
          {
            id: 'ws1',
            kind: 'folder',
            name: 'demo',
            path: temp,
            branch: 'main',
            hostId: 'local'
          }
        ],
        truncated: false
      }),
      'editor.open': () => ({ opened: true }),
      'statusBar.update': () => ({ ok: true })
    }
  });

  const mounted = await mountWorker(worker, {
    host,
    events: ['workspace.changed'],
    commands: ['graphify.open', 'graphify.refresh', 'graphify.focus']
  });

  try {
    assert.equal(mounted.refusals.length, 0, 'activation should not be refused');

    const workspaces = await mounted.request('workspaces.list', {});
    assert.equal(workspaces.length, 1);
    assert.equal(workspaces[0]?.id, 'ws1');
    assert.equal(workspaces[0]?.path, temp);
    assert.equal(workspaces[0]?.hasGraph, true);

    const summary = await mounted.request('graph.summary', { workspaceId: 'ws1' });
    assert.equal(summary.loaded, true);
    assert.equal(summary.stats.nodes, 3);
    assert.equal(summary.freshness.isStale, false);
    assert.equal(summary.workspaceId, 'ws1');

    const page = await mounted.request('graph.macroPage', { workspaceId: 'ws1', limit: 50 });
    const pageBytes = Buffer.byteLength(JSON.stringify(page));
    assert.ok(pageBytes < 512 * 1024, `macro page was ${pageBytes} bytes`);
    assert.ok(page.nodes.length >= 1);
    assert.ok(page.nodes.length <= 3);

    const subgraph = await mounted.request('graph.subgraph', {
      workspaceId: 'ws1',
      mode: 'ego',
      nodeId: 'alpha',
      depth: 1
    });
    assert.equal(subgraph.mode, 'ego');
    assert.ok(subgraph.nodes.some((node) => node.id === 'alpha'));

    const search = await mounted.request('graph.search', { workspaceId: 'ws1', query: '' });
    assert.ok(search.hits.some((hit) => hit.id === 'alpha'));
    assert.ok(search.hits.some((hit) => hit.id === 'ext_dep'));
    assert.ok(search.total >= 3);

    const extDetail = await mounted.request('graph.nodeDetail', { workspaceId: 'ws1', id: 'ext_dep' });
    assert.equal(extDetail?.id, 'ext_dep');

    const opened = await mounted.request('editor.open', {
      workspaceId: 'ws1',
      sourceFile: 'src/alpha.ts',
      line: 10
    });
    assert.equal(opened.opened, true);
    assert.equal(opened.copiedLocation, 'src/alpha.ts:L10');
    assert.equal(opened.note, 'Opened src/alpha.ts (jump to L10)');

    const blocked = await mounted.request('editor.open', {
      workspaceId: 'ws1',
      sourceFile: '../etc/passwd'
    });
    assert.equal(blocked.opened, false);
    assert.equal(blocked.note, 'Blocked path outside workspace');

    const editorCalls = host.calls.filter((call) => call.method === 'editor.open');
    assert.equal(editorCalls.length, 1);
    assert.deepEqual(editorCalls[0]?.params, { workspaceId: 'ws1', path: 'src/alpha.ts' });

    const statusCalls = host.calls.filter((call) => call.method === 'statusBar.update');
    assert.ok(statusCalls.length >= 1);
    const latestStatus = statusCalls[statusCalls.length - 1]?.params as {
      id?: string;
      tone?: string;
    };
    assert.equal(latestStatus.id, 'graphify-status');
    assert.equal(latestStatus.tone, 'success');

    const virtual = await mounted.request('graph.summary', {
      workspaceId: 'document',
      rawGraphText: JSON.stringify({
        nodes: [{ id: 'only', label: 'only', community: 'c', file_type: 'code' }],
        links: []
      })
    });
    assert.equal(virtual.loaded, true);
    assert.equal(virtual.workspaceId, 'document');
    assert.equal(virtual.stats.nodes, 1);

    const refreshed = await mounted.command('graphify.refresh');
    assert.equal((refreshed as { loaded?: boolean }).loaded, true);

    await mounted.command('graphify.open');
    assert.ok(mounted.logs.some((line) => line.includes('graphify.open')));
    assert.ok(mounted.posts.some((post) => post.event === 'graph.updated'));

    const prevBin = process.env.GRAPHIFY_BIN;
    process.env.GRAPHIFY_BIN = '/nonexistent/graphify-missing';
    try {
      const syncRes = await mounted.request('graph.sync', { workspaceId: 'ws1', mode: 'update' });
      assert.equal(syncRes.ok, false);
      assert.ok(syncRes.error?.includes('graphify CLI not found'));
    } finally {
      if (prevBin === undefined) delete process.env.GRAPHIFY_BIN;
      else process.env.GRAPHIFY_BIN = prevBin;
    }
  } finally {
    await mounted.deactivate();
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('graphify studio worker follows only the focused project/workspace and falls back to project path', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-orca-proj-'));
  const projADir = path.join(root, 'proj-a');
  const worktreeADir = path.join(root, 'proj-a-wt');
  const projBDir = path.join(root, 'proj-b');
  fs.mkdirSync(path.join(projADir, 'graphify-out'), { recursive: true });
  fs.mkdirSync(worktreeADir, { recursive: true });
  fs.mkdirSync(path.join(projBDir, 'graphify-out'), { recursive: true });
  fs.writeFileSync(path.join(projADir, 'graphify-out', 'graph.json'), JSON.stringify(SAMPLE_GRAPH), 'utf8');
  fs.writeFileSync(
    path.join(projBDir, 'graphify-out', 'graph.json'),
    JSON.stringify({ nodes: [{ id: 'b1', label: 'b1', community: '0', file_type: 'code' }], links: [] }),
    'utf8'
  );

  let currentContext = {
    workspaceId: 'ws-a',
    branch: 'feat/x',
    displayName: 'feat-x',
    terminals: []
  };

  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write', 'storage:own', 'settings:own'],
    settings: { graphPath: 'graphify-out/graph.json', defaultLens: 'map' },
    results: {
      'workspace.readContext': () => currentContext,
      'project.list': () => ({
        projects: [
          { id: 'proj:a', name: 'ProjectA', kind: 'git', hostId: 'local', path: projADir },
          { id: 'proj:b', name: 'ProjectB', kind: 'git', hostId: 'local', path: projBDir }
        ],
        truncated: false
      }),
      'workspace.list': () => ({
        workspaces: [
          {
            id: 'ws-b',
            kind: 'worktree',
            name: 'main',
            project: 'ProjectB',
            projectId: 'proj:b',
            path: projBDir,
            branch: 'main',
            hostId: 'local'
          },
          {
            id: 'ws-a',
            kind: 'worktree',
            name: 'feat-x',
            project: 'ProjectA',
            projectId: 'proj:a',
            path: worktreeADir,
            branch: 'feat/x',
            hostId: 'local'
          }
        ],
        truncated: false
      }),
      'statusBar.update': () => ({ ok: true })
    }
  });

  const mounted = await mountWorker(worker, {
    host,
    events: ['workspace.changed'],
    commands: ['graphify.open', 'graphify.refresh', 'graphify.focus']
  });

  try {
    const workspaces = await mounted.request('workspaces.list', {});
    assert.equal(workspaces[0]?.id, 'ws-a', 'focused workspace should be sorted first');
    assert.equal(workspaces[0]?.name, 'ProjectA (feat-x)');
    assert.equal(workspaces[0]?.hasGraph, true, 'worktree should inherit project root graph');

    const initialPosts = mounted.posts.filter((p) => p.event === 'graph.updated');
    assert.equal(initialPosts.length, 1, 'startup sync should publish only the focused workspace');
    assert.equal((initialPosts[0]?.payload as { workspaceId?: string }).workspaceId, 'ws-a');

    // Terminal churn inside same workspace should not re-publish
    await mounted.emit('workspace.changed', {
      context: { ...currentContext, terminals: [{ id: 't1', title: 'zsh' }] }
    });
    assert.equal(mounted.posts.filter((p) => p.event === 'graph.updated').length, 1);

    // Switching selected project to ws-b publishes ws-b
    currentContext = {
      workspaceId: 'ws-b',
      branch: 'main',
      displayName: 'main',
      terminals: []
    };
    await mounted.emit('workspace.changed', { context: currentContext });
    const afterSwitchPosts = mounted.posts.filter((p) => p.event === 'graph.updated');
    assert.equal(afterSwitchPosts.length, 2);
    assert.equal((afterSwitchPosts[1]?.payload as { workspaceId?: string }).workspaceId, 'ws-b');
    for (const post of afterSwitchPosts) {
      assert.ok(
        Buffer.byteLength(JSON.stringify(post.payload)) < 1024,
        'graph.updated push event must stay lightweight under 1 KiB'
      );
    }
  } finally {
    await mounted.deactivate();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function toolText(response: { result?: unknown } | null): string {
  const content = (response?.result as { content?: Array<{ text?: string }> } | undefined)?.content;
  return content?.[0]?.text ?? '';
}

async function waitFor(predicate: () => boolean, timeoutMs = 1500): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return predicate();
}

test('graphify studio worker bridges chat, agents, navigation, and context packets', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-orca-chat-'));
  const graphDir = path.join(temp, 'graphify-out');
  fs.mkdirSync(graphDir, { recursive: true });
  fs.writeFileSync(path.join(graphDir, 'graph.json'), JSON.stringify(SAMPLE_GRAPH), 'utf8');

  const host = mockHost({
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
    results: {
      'workspace.readContext': () => ({
        workspaceId: 'ws1',
        branch: 'main',
        displayName: 'demo',
        terminals: []
      }),
      'workspace.list': () => ({
        workspaces: [
          {
            id: 'ws1',
            kind: 'folder',
            name: 'demo',
            path: temp,
            branch: 'main',
            hostId: 'local'
          }
        ],
        truncated: false
      }),
      'project.list': () => ({ projects: [], truncated: false }),
      'statusBar.update': () => ({ ok: true }),
      'agents.list': () => ({
        agents: [
          { terminalId: 'term-done', title: null, agent: 'codex', state: 'done', stateStartedAt: 1 },
          { terminalId: 'term-live', title: 'Review', agent: 'claude', state: 'working', stateStartedAt: 2 }
        ]
      }),
      'terminal.list': () => ({
        terminals: [
          { id: 'term-live', title: 'Review' },
          { id: 'term-shell', title: 'zsh' }
        ],
        truncated: false
      }),
      'terminal.sendText': () => ({ accepted: true }),
      'agent.launch': () => ({ terminalId: 'term-launched' })
    }
  });

  const mounted = await mountWorker(worker, {
    host,
    events: ['workspace.changed'],
    commands: ['graphify.open', 'graphify.refresh', 'graphify.focus']
  });

  try {
    assert.equal(mounted.refusals.length, 0, 'activation should not be refused');

    const packet = await mounted.request('context.build', {
      workspaceId: 'ws1',
      kind: 'node',
      nodeId: 'alpha'
    });
    assert.ok(packet.markdown.includes('alpha'));
    assert.ok(packet.nodeCount >= 1);

    const targets = await mounted.request('chat.targets', { workspaceId: 'ws1' });
    assert.deepEqual(
      targets.map((target) => target.id),
      ['term-live', 'term-done', 'term-shell']
    );
    assert.equal(targets[0]?.label, 'claude (Review)');
    assert.equal(targets[0]?.kind, 'agent');
    assert.equal(targets[1]?.label, 'codex (done)');
    assert.equal(targets[2]?.label, 'zsh');
    assert.equal(targets[2]?.kind, 'terminal');

    const held = await mounted.request('chat.send', {
      workspaceId: 'ws1',
      text: 'look at alpha',
      enter: false
    });
    assert.equal(held.ok, true);
    assert.equal(held.delivery, 'terminal');
    assert.equal(held.targetLabel, 'claude (Review)');

    const submitted = await mounted.request('chat.send', {
      workspaceId: 'ws1',
      targetId: 'term-shell',
      text: 'ls',
      enter: true
    });
    assert.equal(submitted.ok, true);
    assert.equal(submitted.targetLabel, 'zsh');

    const sends = host.calls.filter((call) => call.method === 'terminal.sendText');
    assert.equal(sends.length, 2);
    assert.deepEqual(sends[0]?.params, {
      terminalId: 'term-live',
      text: 'look at alpha',
      enter: false
    });
    assert.deepEqual(sends[1]?.params, {
      terminalId: 'term-shell',
      text: 'ls',
      enter: true
    });

    const launched = await mounted.request('agent.launch', {
      workspaceId: 'ws1',
      agent: 'claude',
      prompt: 'explain alpha'
    });
    assert.equal(launched.ok, true);
    assert.equal(launched.terminalId, 'term-launched');
    const launches = host.calls.filter((call) => call.method === 'agent.launch');
    assert.equal(launches.length, 1);
    assert.deepEqual(launches[0]?.params, {
      workspaceId: 'ws1',
      agent: 'claude',
      prompt: 'explain alpha'
    });

    const rejected = await mounted.request('agent.launch', {
      workspaceId: 'ws1',
      agent: 'gemini',
      prompt: 'nope'
    });
    assert.equal(rejected.ok, false);
    assert.ok(rejected.error?.includes('Unknown agent'));
    assert.equal(host.calls.filter((call) => call.method === 'agent.launch').length, 1);

    const navigated = await mounted.request('graph.navigate', {
      lens: 'dag',
      dagMode: 'ego',
      nodeId: 'alpha',
      note: 'from-rpc'
    });
    assert.equal(navigated.ok, true);
    const rpcNav = mounted.posts.filter((post) => post.event === 'graph.navigate');
    assert.ok(rpcNav.length >= 1);
    const rpcPayload = (rpcNav[rpcNav.length - 1]?.payload as { payload?: { nodeId?: string; lens?: string } })
      .payload;
    assert.equal(rpcPayload?.nodeId, 'alpha');
    assert.equal(rpcPayload?.lens, 'dag');

    const focused = await mounted.command('graphify.focus', { node: 'beta', lens: 'map' });
    assert.equal((focused as { ok?: boolean }).ok, true);
    const commandNav = mounted.posts.filter((post) => post.event === 'graph.navigate');
    const commandPayload = (
      commandNav[commandNav.length - 1]?.payload as { payload?: { nodeId?: string; lens?: string } }
    ).payload;
    assert.equal(commandPayload?.nodeId, 'beta');
    assert.equal(commandPayload?.lens, 'map');

    const navFile = path.join(os.tmpdir(), 'graphify-studio-nav.json');
    let prevTs = 0;
    try {
      const existing = JSON.parse(fs.readFileSync(navFile, 'utf8')) as { ts?: number };
      if (typeof existing.ts === 'number') prevTs = existing.ts;
    } catch {
      // No prior nav signal file.
    }
    fs.writeFileSync(
      navFile,
      JSON.stringify({
        ts: Math.max(Date.now() + 100, prevTs + 1),
        payload: { lens: 'dag', dagMode: 'blast', nodeId: 'alpha', note: 'from-bridge' }
      }),
      'utf8'
    );
    const sawBridge = await waitFor(() =>
      mounted.posts.some((post) => {
        if (post.event !== 'graph.navigate') return false;
        const payload = (post.payload as { payload?: { note?: string } }).payload;
        return payload?.note === 'from-bridge';
      })
    );
    assert.equal(sawBridge, true, 'nav bridge file should forward into the panel');
  } finally {
    await mounted.deactivate();
    fs.rmSync(path.join(os.tmpdir(), 'graphify-studio-nav.json'), { force: true });
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('graphify studio MCP server lists tools and resolves focus plus context', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-orca-mcp-'));
  const graphDir = path.join(temp, 'graphify-out');
  fs.mkdirSync(graphDir, { recursive: true });
  fs.writeFileSync(path.join(graphDir, 'graph.json'), JSON.stringify(SAMPLE_GRAPH), 'utf8');
  const navFile = path.join(os.tmpdir(), 'graphify-studio-nav.json');

  try {
    const listed = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    const names = (
      (listed?.result as { tools?: Array<{ name: string }> } | undefined)?.tools ?? []
    ).map((tool) => tool.name);
    assert.deepEqual(names, [
      'graphify_focus_node',
      'graphify_show_path',
      'graphify_show_community',
      'graphify_get_context'
    ]);

    const focused = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'graphify_focus_node',
        arguments: { repoPath: temp, node: 'alpha', lens: 'dag', dagMode: 'ego', note: 'focus-alpha' }
      }
    });
    const focus = JSON.parse(toolText(focused)) as { id?: string; location?: string };
    assert.equal(focus.id, 'alpha');
    assert.equal(focus.location, 'src/alpha.ts:10');
    const signal = JSON.parse(fs.readFileSync(navFile, 'utf8')) as {
      payload?: { nodeId?: string; lens?: string; dagMode?: string; note?: string };
    };
    assert.equal(signal.payload?.nodeId, 'alpha');
    assert.equal(signal.payload?.lens, 'dag');
    assert.equal(signal.payload?.dagMode, 'ego');
    assert.equal(signal.payload?.note, 'focus-alpha');

    const byLabel = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'graphify_focus_node', arguments: { repoPath: temp, node: 'Alpha' } }
    });
    const labeled = JSON.parse(toolText(byLabel)) as { id?: string };
    assert.equal(labeled.id, 'alpha');

    const context = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'graphify_get_context', arguments: { repoPath: temp, kind: 'node', node: 'alpha' } }
    });
    const markdown = toolText(context);
    assert.ok(markdown.includes('alpha'));
    assert.ok(markdown.includes('src/alpha.ts'));
    assert.equal((context?.result as { isError?: boolean } | undefined)?.isError, undefined);

    const pathPacket = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'graphify_show_path', arguments: { repoPath: temp, from: 'alpha', to: 'beta' } }
    });
    const parsedPath = JSON.parse(toolText(pathPacket)) as { markdown?: string };
    assert.ok(parsedPath.markdown?.includes('alpha'));
    assert.ok(parsedPath.markdown?.includes('beta'));

    const community = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'graphify_show_community', arguments: { repoPath: temp, communityId: 'core' } }
    });
    assert.ok(toolText(community).includes('Community'));

    const missing = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: { name: 'graphify_focus_node', arguments: { repoPath: temp, node: 'missing-symbol' } }
    });
    assert.equal((missing?.result as { isError?: boolean } | undefined)?.isError, true);

    const initialized = await handleMcpRequest({ jsonrpc: '2.0', method: 'notifications/initialized' });
    assert.equal(initialized, null);

    const mcpPath = fileURLToPath(new URL('../dist/mcp.mjs', import.meta.url));
    const child = spawn(process.execPath, [mcpPath], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    const send = (message: unknown) => {
      child.stdin.write(`${JSON.stringify(message)}\n`);
    };
    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '0' } }
    });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'ping' });
    send({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    send({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'graphify_focus_node', arguments: { repoPath: temp, node: 'beta', lens: 'map' } }
    });
    child.stdin.end();
    const exitCode = await new Promise<number | null>((resolve) => {
      const timer = setTimeout(() => {
        child.kill();
        resolve(null);
      }, 8000);
      child.on('exit', (code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });
    assert.equal(exitCode, 0, `mcp stdio exited ${exitCode}: ${stderr}`);
    const messages = stdout
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as { id?: number; result?: { protocolVersion?: string; tools?: unknown[]; content?: Array<{ text?: string }> } });
    assert.equal(messages.length, 4, `expected 4 stdio responses, got ${messages.length}: ${stdout}`);
    assert.equal(messages[0]?.result?.protocolVersion, '2024-11-05');
    assert.deepEqual(messages[1]?.result, {});
    assert.equal(messages[2]?.result?.tools?.length, 4);
    const stdioFocus = JSON.parse(messages[3]?.result?.content?.[0]?.text ?? '{}') as { id?: string; location?: string };
    assert.equal(stdioFocus.id, 'beta');
    assert.equal(stdioFocus.location, 'src/beta.ts:4');
  } finally {
    fs.rmSync(navFile, { force: true });
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('SERVER_INFO.version equals the package version', async () => {
  const pkgPath = fileURLToPath(new URL('../package.json', import.meta.url));
  const manifestPath = fileURLToPath(new URL('../../../orca-plugin.json', import.meta.url));
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version: string };
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { version: string };
  assert.equal(pkg.version, manifest.version);
  assert.equal(SERVER_INFO.version, pkg.version);
  const initialized = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '0' } }
  });
  const serverInfo = (initialized?.result as { serverInfo?: { version?: string } } | undefined)?.serverInfo;
  assert.equal(serverInfo?.version, SERVER_INFO.version);
});

// Issue #3 scenarios: workspaces in a WSL or SSH runtime, next to the local ones that must keep
// working. The `S<n>:` prefix is the scenario id; test-support/scenarios.ts holds each setup.
//
// `workspace.readContext` carries no hostId or path, only `workspaceId`. When `workspace.list` is
// empty, the worker derives a WSL path from a `<repoId>::<posix path>` id and reads the graph there,
// read-only. The distro comes from the matching `project.list` row's hostId, or from probing the
// distros when exactly one of them has the graph file.

type Mounted = Awaited<ReturnType<typeof mountWorker>>;

async function runScenario(scenario: Scenario, body: (mounted: Mounted) => Promise<void>): Promise<void> {
  try {
    const mounted = await withinMs(
      2000,
      mountWorker(worker, { host: scenario.host, events: ['workspace.changed'] })
    );
    try {
      await body(mounted);
    } finally {
      await mounted.deactivate();
    }
  } finally {
    // A failed mount returns no handle to deactivate, and its open file watchers would hang the run.
    worker.deactivate();
    scenario.cleanup();
  }
}

/** Fails instead of hanging the suite when the worker waits on a share that never answers. */
async function withinMs<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`the worker was still blocked after ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

async function expectRuntimeMessage(mounted: Mounted): Promise<void> {
  const summary = await mounted.request('graph.summary', {});
  assert.equal(summary.loaded, false);
  assert.equal(
    summary.error,
    'The focused workspace is open in a remote runtime (WSL or SSH) that this worker cannot reach.'
  );
}

test('S1: a local workspace with a graph loads it, by focus and by id', async () => {
  await runScenario(buildScenario('S1'), async (mounted) => {
    const workspaces = await mounted.request('workspaces.list', {});
    assert.equal(workspaces[0]?.id, LOCAL_ID);
    assert.equal(workspaces[0]?.hasGraph, true);
    for (const input of [{}, { workspaceId: LOCAL_ID }]) {
      const summary = await mounted.request('graph.summary', input);
      assert.equal(summary.loaded, true, summary.error ?? 'expected the local graph to load');
      assert.equal(summary.workspaceId, LOCAL_ID);
      assert.equal(summary.stats.nodes, 3);
    }
  });
});

test('S1: graph.sync on a local workspace does run graphify', async () => {
  // Control for the marker-absent checks in S6, S7m and S10: the fake CLI is found and leaves its marker.
  const scenario = buildScenario('S1');
  await runScenario(scenario, async (mounted) => {
    assert.equal(scenario.graphifyRan(), false);
    const sync = await mounted.request('graph.sync', { workspaceId: LOCAL_ID, mode: 'update' });
    assert.equal(sync.ok, true, sync.error ?? 'expected the fake graphify to succeed');
    assert.equal(scenario.graphifyRan(), true, 'the fake graphify must be the one the worker spawns');
  });
});

test('S1: a listed WSL runtime workspace whose path the worker can reach loads graphify-out/graph.json', async () => {
  // Guard: when Orca hands the worker a path it can already read (as a UNC path would be on a
  // Windows host), the runtime hostId must not stop the plugin from loading the graph.
  const scenario = buildScenario('S1', {
    focusedId: 'wsl-ws',
    workspaces: (localDir) => [workspaceRow('wsl-ws', localDir, 'runtime:wsl%3Adebian')]
  });
  await runScenario(scenario, async (mounted) => {
    const workspaces = await mounted.request('workspaces.list', {});
    assert.equal(workspaces[0]?.hasGraph, true);
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, true);
    assert.equal(summary.workspaceId, 'wsl-ws');
    assert.equal(summary.stats.nodes, 3);
  });
});

test('S1: a listed local workspace with a `::` id still loads from its listed path', async () => {
  const scenario = buildScenario('S1', {
    focusedId: DERIVED_ID,
    workspaces: (localDir) => [workspaceRow(DERIVED_ID, localDir, 'local')],
    distros: { debian: ONE_NODE_GRAPH },
    probe: {}
  });
  await runScenario(scenario, async (mounted) => {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, true);
    assert.equal(summary.workspaceId, DERIVED_ID);
    assert.equal(summary.stats.nodes, 3, 'must read the listed path, not the id-derived one');
  });
});

test('S2: a local workspace without a graph gets the loader message that says how to create one', async () => {
  await runScenario(buildScenario('S2'), async (mounted) => {
    const workspaces = await mounted.request('workspaces.list', {});
    assert.equal(workspaces[0]?.id, LOCAL_ID);
    assert.equal(workspaces[0]?.hasGraph, false);
    for (const input of [{}, { workspaceId: LOCAL_ID }]) {
      const summary = await mounted.request('graph.summary', input);
      assert.equal(summary.loaded, false);
      assert.equal(summary.workspaceId, LOCAL_ID);
      assert.match(summary.error ?? '', /^No graph found at graphify-out\/graph\.json\. Run: graphify extract/);
    }
  });
});

test('S3: win32 + distro named by the project hostId loads the graph from \\\\wsl.localhost', async () => {
  await runScenario(buildScenario('S3'), async (mounted) => {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, true, summary.error ?? 'expected the derived graph to load');
    assert.equal(summary.workspaceId, DERIVED_ID);
    // The hostId names debian, so ubuntu's one-node graph must not win.
    assert.equal(summary.stats.nodes, 3);

    const byId = await mounted.request('graph.summary', { workspaceId: DERIVED_ID });
    assert.equal(byId.loaded, true);
    assert.equal(byId.stats.nodes, 3);

    const search = await mounted.request('graph.search', { workspaceId: DERIVED_ID, query: 'alpha' });
    assert.ok(search.hits.some((hit) => hit.id === 'alpha'));
  });
});

test('S4: win32 + unknown distro loads the graph when exactly one distro has it', async () => {
  await runScenario(buildScenario('S4'), async (mounted) => {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, true, summary.error ?? 'expected the derived graph to load');
    assert.equal(summary.workspaceId, DERIVED_ID);
    assert.equal(summary.stats.nodes, 3);
  });
});

test('S4: an ambiguous distro (two have the graph) keeps the runtime message', async () => {
  const scenario = buildScenario('S4', { distros: { Debian: SAMPLE_GRAPH, Ubuntu: ONE_NODE_GRAPH } });
  await runScenario(scenario, expectRuntimeMessage);
});

test('S5: a focused WSL workspace that workspace.list does not return gets a runtime message, not "No workspace is open"', async () => {
  // On a Windows host whose workspaces all live in the `Debian (WSL)` runtime, Orca's worker
  // `workspace.list` comes back empty while `workspace.readContext` still names the focused one.
  await runScenario(buildScenario('S5', { focusedId: 'wsl-ws', probe: null }), async (mounted) => {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, false);
    assert.notEqual(summary.error, 'No workspace is open');
    assert.match(summary.error ?? '', /runtime|WSL|SSH/i);

    const sync = await mounted.request('graph.sync', { mode: 'update' });
    assert.equal(sync.ok, false);
    assert.notEqual(sync.error, 'No workspace is open to scan.');
    assert.match(sync.error ?? '', /runtime|WSL|SSH/i);
  });
});

test('S5: keeps the runtime message when no distro is known or listable', async () => {
  const scenario = buildScenario('S5', { distros: { debian: SAMPLE_GRAPH }, probe: { listDistros: () => [] } });
  await runScenario(scenario, expectRuntimeMessage);
});

test('S5: keeps the runtime message when the derived path is unreachable', async () => {
  const scenario = buildScenario('S5', { distros: {}, probe: { listDistros: () => ['debian'] } });
  await runScenario(scenario, expectRuntimeMessage);
});

test('S5: a WSL folder without a graph says how to create one, and loads it once it exists', async () => {
  const scenario = buildScenario('S5');
  await runScenario(scenario, async (mounted) => {
    const before = await mounted.request('graph.summary', {});
    assert.equal(before.loaded, false);
    assert.equal(before.workspaceId, DERIVED_ID);
    assert.match(before.error ?? '', /No graph found.*graphify extract/);
    const [row] = await mounted.request('workspaces.list', {});
    assert.equal(row?.hasGraph, false);

    writeGraph(path.join(scenario.distroRoot, 'debian', DERIVED_PATH), SAMPLE_GRAPH);
    const after = await mounted.request('graph.summary', {});
    assert.equal(after.loaded, true, after.error ?? 'a graph created outside the panel must load');
  });
});

test('S5: a focused WSL workspace loads while local workspaces are listed too', async () => {
  const scenario = buildScenario('S5', {
    distros: { debian: SAMPLE_GRAPH },
    localGraph: ONE_NODE_GRAPH,
    workspaces: (localDir) => [workspaceRow(LOCAL_ID, localDir, 'local')]
  });
  await runScenario(scenario, async (mounted) => {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.workspaceId, DERIVED_ID);
    assert.equal(summary.stats.nodes, 3);
    const rows = await mounted.request('workspaces.list', {});
    assert.deepEqual(rows.map((row) => row.id), [DERIVED_ID, LOCAL_ID]);
    const local = await mounted.request('graph.summary', { workspaceId: LOCAL_ID });
    assert.equal(local.stats.nodes, 1);
  });
});

test('S5: keeps the runtime message for ids it cannot parse and off win32', async () => {
  const distros = { debian: SAMPLE_GRAPH };
  for (const focusedId of ['wsl-ws', `${DERIVED_REPO_ID}::C:\\code\\repo`, `${DERIVED_REPO_ID}::home/nagel/repo`]) {
    await runScenario(buildScenario('S5', { focusedId, distros }), expectRuntimeMessage);
  }
  await runScenario(buildScenario('S5', { distros, probe: { platform: 'linux' } }), expectRuntimeMessage);
});

test('S5: a distro listed only under \\\\wsl$\\ loads its graph from that share, listed once', async () => {
  const reads: string[] = [];
  const scenario = buildScenario('S5', {
    distros: { Debian: ONE_NODE_GRAPH },
    legacyDistros: { Debian: SAMPLE_GRAPH },
    probe: {
      readdir: async (root) => {
        reads.push(root);
        if (root !== WSL_LEGACY_SHARE) throw new Error('ENOENT');
        return [{ name: 'Debian', isFile: () => false }];
      }
    }
  });
  await runScenario(scenario, async (mounted) => {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, true, summary.error ?? 'expected the derived graph to load');
    assert.equal(summary.stats.nodes, 3, 'must read the \\\\wsl$\\ share the distro was listed under');
    await mounted.request('graph.summary', {});
    assert.deepEqual(reads, ['\\\\wsl.localhost\\', '\\\\wsl$\\'], 'later calls must reuse the cached listing');
  });
});

test('S5: a failing project.list keeps the runtime message and never probes WSL', async () => {
  // Without project.list the host is unknown because of an error: it may well be an SSH project.
  let listings = 0;
  const scenario = buildScenario('S5', {
    projectListFails: true,
    distros: { debian: SAMPLE_GRAPH },
    probe: {
      listDistros: () => {
        listings += 1;
        return ['debian'];
      }
    }
  });
  await runScenario(scenario, async (mounted) => {
    await expectRuntimeMessage(mounted);
    assert.equal(listings, 0, 'WSL distros must not be listed when project.list failed');
  });
});

test('S6: an SSH workspace row reports that its graph is out of the worker\'s reach instead of "run graphify extract"', async () => {
  await runScenario(buildScenario('S6'), async (mounted) => {
    const workspaces = await mounted.request('workspaces.list', {});
    assert.equal(workspaces.length, 1);
    assert.equal(workspaces[0]?.id, SSH_ID);
    assert.equal(workspaces[0]?.hasGraph, false);

    const summary = await mounted.request('graph.summary', { workspaceId: SSH_ID });
    assert.equal(summary.loaded, false);
    assert.match(summary.error ?? '', /SSH|remote|runtime/i);

    const sync = await mounted.request('graph.sync', { workspaceId: SSH_ID, mode: 'update' });
    assert.equal(sync.ok, false);
    assert.match(sync.error ?? '', /SSH|remote|runtime/i);
  });
});

test('S6: the id fallback is never used for an SSH project, even when a distro has the same path', async () => {
  const scenario = buildScenario('S6', {
    focusedId: DERIVED_ID,
    workspaces: () => [],
    projects: [derivedProject('ssh:devbox')],
    distros: { debian: SAMPLE_GRAPH },
    probe: {}
  });
  await runScenario(scenario, async (mounted) => {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, false);
    assert.match(summary.error ?? '', /SSH|remote|runtime/i);
    const sync = await mounted.request('graph.sync', { mode: 'update' });
    assert.equal(sync.ok, false);
  });
});

test('S6: graph.sync never runs graphify for an SSH workspace, even when its path also exists locally', async () => {
  const scenario = buildScenario('S6', {
    localGraph: SAMPLE_GRAPH,
    workspaces: (localDir) => [workspaceRow(SSH_ID, localDir, 'ssh:devbox')]
  });
  await runScenario(scenario, async (mounted) => {
    const summary = await mounted.request('graph.summary', { workspaceId: SSH_ID });
    assert.equal(summary.loaded, false, 'a local directory at the SSH path is not the SSH workspace');
    for (const input of [
      { mode: 'update' as const },
      { mode: 'extract' as const },
      { workspaceId: SSH_ID, mode: 'update' as const }
    ]) {
      const sync = await mounted.request('graph.sync', input);
      assert.equal(sync.ok, false);
      assert.match(sync.error ?? '', /SSH/);
    }
    assert.equal(scenario.graphifyRan(), false, 'graphify must not be spawned for an SSH workspace');
  });
});

// S7m: the panel asks for a workspace that workspace.list does not return (for example a WSL one)
// while a different, local workspace is listed and focused.

test('S7m: graph.summary for an unlisted workspaceId does not return the focused workspace\'s graph', async () => {
  await runScenario(buildScenario('S7m'), async (mounted) => {
    const summary = await mounted.request('graph.summary', { workspaceId: MISSING_ID });
    assert.equal(
      summary.loaded,
      false,
      `asked for "${MISSING_ID}", which is not listed, but got the graph of "${summary.workspaceId}" (${summary.stats.nodes} nodes)`
    );
    assert.notEqual(summary.workspaceId, LOCAL_ID);
    assert.equal(summary.stats.nodes, 0);
    assert.ok(summary.error, 'an unlisted workspace must be reported with an error');
  });
});

test('S7m: graph.macroPage and graph.search for an unlisted workspaceId do not return the focused workspace\'s nodes', async () => {
  // Refusing the request is as good as an empty answer, so a rejection counts as no nodes.
  await runScenario(buildScenario('S7m'), async (mounted) => {
    const page = await mounted.request('graph.macroPage', { workspaceId: MISSING_ID, limit: 50 }).catch(() => null);
    const search = await mounted.request('graph.search', { workspaceId: MISSING_ID, query: 'alpha' }).catch(() => null);
    assert.deepEqual(
      { page: page?.nodes.map((node) => node.id) ?? [], search: search?.hits.map((hit) => hit.id) ?? [] },
      { page: [], search: [] },
      `nodes of the focused "${LOCAL_ID}" were returned for the unlisted "${MISSING_ID}"`
    );
  });
});

test('S7m: graph.sync for an unlisted workspaceId fails and does not run graphify in the focused workspace', async () => {
  const scenario = buildScenario('S7m');
  await runScenario(scenario, async (mounted) => {
    const sync = await mounted.request('graph.sync', { workspaceId: MISSING_ID, mode: 'update' });
    assert.equal(sync.ok, false);
    assert.ok(sync.error);
    assert.equal(sync.summary, undefined);
    assert.equal(scenario.graphifyRan(), false, 'graphify must not be spawned in another workspace');
  });
});

// S7m messages: what an explicit, unlisted workspaceId is told. In order:
//   1. it is the focused workspace:  the runtime message, named after the focused workspace;
//   2. it is known to be remote:     "Workspace <id> is in a remote runtime ...";
//   3. anything else:                "Workspace <id> is not open in this Orca window."
// A `<repoId>::<posix path>` id alone proves nothing: local worktrees on macOS and Linux have it too.
// summary, reload and sync must all give the same message.

const FOCUSED_RUNTIME_MESSAGE =
  'The focused workspace is open in a remote runtime (WSL or SSH) that this worker cannot reach.';
const remoteMessage = (id: string) =>
  `Workspace ${id} is in a remote runtime (WSL or SSH) that this worker cannot reach.`;
const notOpenMessage = (id: string) => `Workspace ${id} is not open in this Orca window.`;

async function expectUnlisted(options: ScenarioOptions, workspaceId: string, message: string): Promise<void> {
  const scenario = buildScenario('S7m', options);
  await runScenario(scenario, async (mounted) => {
    const summary = await mounted.request('graph.summary', { workspaceId });
    const reload = await mounted.request('graph.reload', { workspaceId });
    const sync = await mounted.request('graph.sync', { workspaceId, mode: 'update' });
    assert.deepEqual(
      {
        summary: { id: summary.workspaceId, loaded: summary.loaded, error: summary.error },
        reload: { id: reload.workspaceId, loaded: reload.loaded, error: reload.error },
        sync: { ok: sync.ok, error: sync.error }
      },
      {
        summary: { id: workspaceId, loaded: false, error: message },
        reload: { id: workspaceId, loaded: false, error: message },
        sync: { ok: false, error: message }
      },
      `wrong answer for the unlisted "${workspaceId}"`
    );
    if (message === FOCUSED_RUNTIME_MESSAGE) {
      assert.equal(summary.workspaceName, FOCUSED_NAME, 'summary must carry the focused workspace name');
      assert.equal(reload.workspaceName, FOCUSED_NAME, 'reload must carry the focused workspace name');
    }
    assert.equal(scenario.graphifyRan(), false, 'graphify must not be spawned for an unlisted workspace');
  });
}

const onPlatform = (platform: NodeJS.Platform): ScenarioOptions => ({ probe: { platform } });

test('S7m: an opaque unlisted id is "not open in this Orca window"', async () => {
  await expectUnlisted(onPlatform('linux'), MISSING_ID, notOpenMessage(MISSING_ID));
});

test('S7m: an unlisted id is judged by itself, not by the focused workspace being remote', async () => {
  await expectUnlisted(
    { ...onPlatform('linux'), focusedId: 'wsl-ws', workspaces: () => [] },
    MISSING_ID,
    notOpenMessage(MISSING_ID)
  );
});

test('S7m: a closed local worktree (`<repoId>::<posix path>` id) is not called remote on a POSIX host', async () => {
  for (const projects of [[], [derivedProject('local')], [derivedProject(null)], [derivedProject('')]]) {
    await expectUnlisted({ ...onPlatform('linux'), projects }, DERIVED_ID, notOpenMessage(DERIVED_ID));
  }
});

test('S7m: on win32 a project hostId of "local" or a Windows path means the id is not remote', async () => {
  await expectUnlisted(
    { ...onPlatform('win32'), projects: [derivedProject('local')] },
    DERIVED_ID,
    notOpenMessage(DERIVED_ID)
  );
  const windowsId = `${DERIVED_REPO_ID}::C:\\code\\repo`;
  await expectUnlisted(onPlatform('win32'), windowsId, notOpenMessage(windowsId));
});

test('S7m: an unlisted id with an ssh: or runtime: prefix is in a remote runtime', async () => {
  for (const id of ['ssh:devbox', 'runtime:wsl%3Adebian']) {
    await expectUnlisted(onPlatform('linux'), id, remoteMessage(id));
  }
});

test('S7m: an unlisted id whose project row has a remote hostId is in a remote runtime', async () => {
  for (const hostId of ['ssh:devbox', 'runtime:wsl%3Adebian']) {
    await expectUnlisted(
      { ...onPlatform('linux'), projects: [derivedProject(hostId)] },
      DERIVED_ID,
      remoteMessage(DERIVED_ID)
    );
  }
});

test('S7m: on win32 an unlisted POSIX-path id with no host information is in a remote runtime', async () => {
  for (const options of [{ projects: [] }, { projectListFails: true }]) {
    await expectUnlisted({ ...onPlatform('win32'), ...options }, DERIVED_ID, remoteMessage(DERIVED_ID));
  }
});

test('S7m: the focused unlisted workspace keeps the runtime message when its opaque id is sent back', async () => {
  // The panel does this on Refresh: it stores summary.workspaceId and sends it as an explicit id.
  await expectUnlisted(
    { ...onPlatform('linux'), focusedId: 'wsl-ws', workspaces: () => [] },
    'wsl-ws',
    FOCUSED_RUNTIME_MESSAGE
  );
});

test('S7m: being the focused workspace wins over a remote project hostId', async () => {
  const projects = [derivedProject('ssh:devbox')];
  // Once with nothing listed, once next to a listed local workspace that has a graph.
  for (const options of [{ workspaces: () => [] }, {}]) {
    await expectUnlisted(
      { ...onPlatform('linux'), focusedId: DERIVED_ID, projects, ...options },
      DERIVED_ID,
      FOCUSED_RUNTIME_MESSAGE
    );
  }
});

// The worker names a missing workspace "none". The panel stores that and sends it back as an explicit
// id, so "none" must behave exactly like a request without a workspaceId.

test('S7m: the "none" sentinel with nothing open says that no workspace is open', async () => {
  await runScenario(buildScenario('S7m', { noFocus: true, workspaces: () => [] }), async (mounted) => {
    const initial = await mounted.request('graph.summary', {});
    assert.equal(initial.workspaceId, 'none', 'precondition: this is the id the panel stores');
    for (const input of [{}, { workspaceId: 'none' }]) {
      const summary = await mounted.request('graph.summary', input);
      const reload = await mounted.request('graph.reload', input);
      const sync = await mounted.request('graph.sync', { ...input, mode: 'update' });
      assert.deepEqual(
        { summary: summary.error, reload: reload.error, sync: sync.error },
        {
          summary: 'No workspace is open',
          reload: 'No workspace is open',
          sync: 'No workspace is open to scan.'
        },
        `input ${JSON.stringify(input)}`
      );
    }
  });
});

test('S7m: the "none" sentinel with an unlisted focused workspace gives its runtime message', async () => {
  const scenario = buildScenario('S7m', { focusedId: 'wsl-ws', workspaces: () => [] });
  await runScenario(scenario, async (mounted) => {
    const summary = await mounted.request('graph.summary', { workspaceId: 'none' });
    const reload = await mounted.request('graph.reload', { workspaceId: 'none' });
    const sync = await mounted.request('graph.sync', { workspaceId: 'none', mode: 'update' });
    assert.deepEqual(
      { summary: summary.error, reload: reload.error, sync: sync.error },
      { summary: FOCUSED_RUNTIME_MESSAGE, reload: FOCUSED_RUNTIME_MESSAGE, sync: FOCUSED_RUNTIME_MESSAGE }
    );
  });
});

for (const method of ['graph.summary', 'graph.reload'] as const) {
  test(`S7m: ${method} with the "none" sentinel loads the workspace opened since`, async () => {
    await runScenario(buildScenario('S7m'), async (mounted) => {
      const summary = await mounted.request(method, { workspaceId: 'none' });
      assert.equal(summary.loaded, true, summary.error ?? 'expected the focused graph to load');
      assert.equal(summary.workspaceId, LOCAL_ID);
      assert.equal(summary.stats.nodes, 3);
    });
  });
}

test('S7m: graph.sync with the "none" sentinel scans the workspace opened since', async () => {
  const scenario = buildScenario('S7m');
  await runScenario(scenario, async (mounted) => {
    const sync = await mounted.request('graph.sync', { workspaceId: 'none', mode: 'update' });
    assert.equal(sync.ok, true, sync.error ?? 'expected the focused workspace to be scanned');
    assert.equal(sync.summary?.workspaceId, LOCAL_ID);
    assert.equal(scenario.graphifyRan(), true);
  });
});

// No id means the focused workspace. When workspace.list does not return that one, another listed
// workspace must not stand in for it: graph.sync would even run graphify in the wrong repository.
for (const [label, input] of [
  ['without a workspaceId', {}],
  ['with the "none" sentinel', { workspaceId: 'none' }]
] as const) {
  test(`S7m: a request ${label} never uses another listed workspace when the focused one is unlisted`, async () => {
    const scenario = buildScenario('S7m', { focusedId: 'wsl-ws' });
    await runScenario(scenario, async (mounted) => {
      const summary = await mounted.request('graph.summary', input);
      const reload = await mounted.request('graph.reload', input);
      const sync = await mounted.request('graph.sync', { ...input, mode: 'update' });
      const refused = { name: FOCUSED_NAME, loaded: false, nodes: 0, error: FOCUSED_RUNTIME_MESSAGE };
      assert.deepEqual(
        {
          summary: {
            name: summary.workspaceName,
            loaded: summary.loaded,
            nodes: summary.stats.nodes,
            error: summary.error
          },
          reload: { name: reload.workspaceName, loaded: reload.loaded, nodes: reload.stats.nodes, error: reload.error },
          sync: { ok: sync.ok, error: sync.error },
          graphifyRan: scenario.graphifyRan()
        },
        {
          summary: refused,
          reload: refused,
          sync: { ok: false, error: FOCUSED_RUNTIME_MESSAGE },
          graphifyRan: false
        },
        `focused "wsl-ws" is unlisted, so the listed "${LOCAL_ID}" must be neither read nor scanned`
      );
    });
  });
}

test('S7m: with no focused workspace, a request without a workspaceId uses the listed workspace', async () => {
  // Guard for the fix above: only a focused workspace that is not listed may stop the fallback.
  const contexts: ScenarioOptions[] = [{ noFocus: true }, { focusedId: null }];
  for (const options of contexts) {
    const scenario = buildScenario('S7m', {
      ...options,
      // Not named like the context, so it cannot be matched as the focused workspace by name and branch.
      workspaces: (localDir) => [{ ...workspaceRow(LOCAL_ID, localDir, 'local'), name: 'other' }]
    });
    await runScenario(scenario, async (mounted) => {
      for (const method of ['graph.summary', 'graph.reload'] as const) {
        const summary = await mounted.request(method, {});
        assert.equal(summary.loaded, true, summary.error ?? `${method} must load the listed workspace`);
        assert.equal(summary.workspaceId, LOCAL_ID);
        assert.equal(summary.stats.nodes, 3);
      }
      const sync = await mounted.request('graph.sync', { mode: 'update' });
      assert.equal(sync.ok, true, sync.error ?? 'graph.sync must scan the listed workspace');
      assert.equal(sync.summary?.workspaceId, LOCAL_ID);
      assert.equal(scenario.graphifyRan(), true);
    });
  }
});

// Orca has two ids for one workspace: workspace.list uses `identity:wt2:local:<uuid>`, while
// `orca worktree list` uses `<repoId>::<path>`. A listed row's projectId is the repoId.
const LISTED_IDENTITY = 'identity:wt2:local:c03b5f42-7406-4e6e-bb2a-1944f5e2811c';
const FOCUSED_IDENTITY = 'identity:wt2:local:91d2be07-5a3e-4f0b-8c11-6a7de0b4c9f2';
const CLOSED_WORKTREE_ID = `${DERIVED_REPO_ID}::/home/u/closed-worktree`;

/** Two listed worktrees of one repo: the one in `localDir` has the graph, the focused one has none. */
const identityWorktrees: ScenarioOptions = {
  ...onPlatform('linux'),
  focusedId: FOCUSED_IDENTITY,
  projects: [derivedProject('local')],
  workspaces: (localDir) => [
    { ...workspaceRow(FOCUSED_IDENTITY, `${localDir}-focused`, 'local'), projectId: DERIVED_REPO_ID },
    { ...workspaceRow(LISTED_IDENTITY, localDir, 'local'), projectId: DERIVED_REPO_ID }
  ]
};

test('S7m: a `<repoId>::<path>` id uses the listed workspace with that projectId and path', async () => {
  const scenario = buildScenario('S7m', identityWorktrees);
  await runScenario(scenario, async (mounted) => {
    const workspaceId = `${DERIVED_REPO_ID}::${scenario.localDir}`;
    const summary = await mounted.request('graph.summary', { workspaceId });
    const reload = await mounted.request('graph.reload', { workspaceId });
    const sync = await mounted.request('graph.sync', { workspaceId, mode: 'update' });
    // The answer carries the listed id, so that the panel can find it in workspaces.list.
    const loaded = { id: LISTED_IDENTITY, nodes: 3, error: undefined };
    assert.deepEqual(
      {
        summary: { id: summary.workspaceId, nodes: summary.stats.nodes, error: summary.error },
        reload: { id: reload.workspaceId, nodes: reload.stats.nodes, error: reload.error },
        sync: { ok: sync.ok, id: sync.summary?.workspaceId, error: sync.error },
        graphifyRan: scenario.graphifyRan()
      },
      { summary: loaded, reload: loaded, sync: { ok: true, id: LISTED_IDENTITY, error: undefined }, graphifyRan: true },
      'the id names a listed workspace by repo and path, so it must not be refused'
    );
  });
});

test('S7m: a `<repoId>::<path>` id whose path is not listed is refused, even when its repo is listed', async () => {
  await expectUnlisted(identityWorktrees, CLOSED_WORKTREE_ID, notOpenMessage(CLOSED_WORKTREE_ID));
});

test('S7m: a focused `<repoId>::<path>` id of a listed workspace is that workspace, not an unlisted one', async () => {
  const scenario = buildScenario('S7m', identityWorktrees);
  scenario.focus(`${DERIVED_REPO_ID}::${scenario.localDir}`);
  await runScenario(scenario, async (mounted) => {
    const published = publishedIds(mounted);
    const workspaces = await mounted.request('workspaces.list', {});
    const summary = await mounted.request('graph.summary', {});
    const reload = await mounted.request('graph.reload', {});
    const sync = await mounted.request('graph.sync', { mode: 'update' });
    const loaded = { id: LISTED_IDENTITY, nodes: 3, error: undefined };
    assert.deepEqual(
      {
        publishedAtStartup: published,
        firstListed: workspaces[0]?.id,
        summary: { id: summary.workspaceId, nodes: summary.stats.nodes, error: summary.error },
        reload: { id: reload.workspaceId, nodes: reload.stats.nodes, error: reload.error },
        sync: { ok: sync.ok, id: sync.summary?.workspaceId, error: sync.error }
      },
      {
        publishedAtStartup: [LISTED_IDENTITY],
        firstListed: LISTED_IDENTITY,
        summary: loaded,
        reload: loaded,
        sync: { ok: true, id: LISTED_IDENTITY, error: undefined }
      }
    );
  });
});

test('S7m: Windows paths in a `<repoId>::<path>` id match by meaning, not by spelling', async () => {
  const variants: Array<[listed: string, requested: string[]]> = [
    ['C:\\code\\repo', ['C:\\code\\repo', 'C:\\code\\repo\\', 'C:/code/repo', 'c:\\code\\repo', 'c:/Code/Repo/']],
    ['\\\\server\\share\\repo', ['\\\\server\\share\\repo\\', '\\\\SERVER\\Share\\repo']]
  ];
  const refused: string[] = [];
  for (const [listed, requested] of variants) {
    const scenario = buildScenario('S7m', {
      ...identityWorktrees,
      workspaces: (localDir) => [
        { ...workspaceRow(FOCUSED_IDENTITY, localDir, 'local'), projectId: DERIVED_REPO_ID },
        { ...workspaceRow(LISTED_IDENTITY, listed, 'local'), projectId: DERIVED_REPO_ID }
      ]
    });
    await runScenario(scenario, async (mounted) => {
      for (const spelling of requested) {
        const summary = await mounted.request('graph.summary', { workspaceId: `${DERIVED_REPO_ID}::${spelling}` });
        // No graph exists at these paths; answering for the listed row is what counts.
        if (summary.workspaceId !== LISTED_IDENTITY) refused.push(`${spelling} -> ${summary.error ?? summary.workspaceId}`);
      }
    });
  }
  assert.deepEqual(refused, [], 'each of these names the listed workspace');
});

test('S7m: path matching stays exact about other directories, and about case on POSIX', async () => {
  const windows: ScenarioOptions = {
    ...identityWorktrees,
    workspaces: () => [{ ...workspaceRow(FOCUSED_IDENTITY, 'C:\\code\\repo', 'local'), projectId: DERIVED_REPO_ID }]
  };
  for (const other of ['C:\\code\\repo2', 'D:\\code\\repo', 'C:\\code']) {
    const id = `${DERIVED_REPO_ID}::${other}`;
    await expectUnlisted(windows, id, notOpenMessage(id));
  }
  const posix: ScenarioOptions = {
    ...identityWorktrees,
    workspaces: () => [{ ...workspaceRow(FOCUSED_IDENTITY, '/home/u/repo', 'local'), projectId: DERIVED_REPO_ID }]
  };
  const upper = `${DERIVED_REPO_ID}::/home/u/Repo`;
  await expectUnlisted(posix, upper, notOpenMessage(upper));
});

// Focus on an unlisted workspace: the worker must keep following it. The panel treats graph.updated
// for another id as a workspace switch, so publishing a listed workspace would take the panel there.

const WORKSPACE_A = 'identity:wt2:local:0a6f2c1e-7b1d-4c52-9d0e-3f4a5b6c7d8e';
const WORKSPACE_B = 'identity:wt2:local:1b7e3d2f-8c2e-4d63-8e1f-405b6c7d8e9f';

/** Lists b, then a. Only a has a graph. */
const listedAandB: ScenarioOptions = {
  ...onPlatform('linux'),
  focusedId: WORKSPACE_A,
  workspaces: (localDir) => [
    workspaceRow(WORKSPACE_B, `${localDir}-b`, 'local'),
    workspaceRow(WORKSPACE_A, localDir, 'local')
  ]
};

function publishedIds(mounted: Mounted, since = 0): Array<string | undefined> {
  return mounted.posts
    .slice(since)
    .filter((post) => post.event === 'graph.updated')
    .map((post) => (post.payload as { workspaceId?: string }).workspaceId);
}

test('S7m: with an unlisted focus, a background graph change in another workspace is not published', async () => {
  const scenario = buildScenario('S7m', listedAandB);
  await runScenario(scenario, async (mounted) => {
    // a was focused at startup, so its graph file is watched. Then the focus moves away.
    await mounted.emit('workspace.changed', { context: scenario.focus('wsl-ws') });
    const posts = mounted.posts.length;
    const statusUpdates = scenario.host.callsOf('statusBar.update').length;
    const listings = scenario.host.callsOf('workspace.list').length;

    // A watcher that has just started can miss a write on macOS, so write again until the worker reacts.
    // Each wait is longer than the worker's 300 ms debounce, which a new write restarts.
    const graphFile = path.join(scenario.localDir, 'graphify-out', 'graph.json');
    let reloaded = false;
    for (let attempt = 0; attempt < 8 && !reloaded; attempt += 1) {
      fs.writeFileSync(graphFile, JSON.stringify(ONE_NODE_GRAPH), 'utf8');
      reloaded = await waitFor(() => scenario.host.callsOf('workspace.list').length > listings, 800);
    }
    assert.equal(reloaded, true, 'precondition: the changed graph file triggers a reload');
    // The reload has started; let it finish before checking what it published.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const statusAfter = scenario.host.callsOf('statusBar.update').length;
    const published = publishedIds(mounted, posts);
    const summary = await mounted.request('graph.summary', { workspaceId: WORKSPACE_A });
    assert.equal(summary.stats.nodes, 1, 'precondition: the reload has finished');

    assert.deepEqual(published, [], 'the panel would switch to the workspace that changed');
    assert.equal(statusAfter, statusUpdates, 'the status bar must not show another workspace');
  });
});

test('S7m: with an unlisted focus, reload and sync of a named workspace are not published', async () => {
  const scenario = buildScenario('S7m', listedAandB);
  await runScenario(scenario, async (mounted) => {
    await mounted.emit('workspace.changed', { context: scenario.focus('wsl-ws') });
    const check = async (when: string) => {
      const posts = mounted.posts.length;
      const statusUpdates = scenario.host.callsOf('statusBar.update').length;
      assert.equal((await mounted.request('graph.reload', { workspaceId: WORKSPACE_A })).loaded, true);
      assert.equal((await mounted.request('graph.sync', { workspaceId: WORKSPACE_A, mode: 'update' })).ok, true);
      assert.deepEqual(publishedIds(mounted, posts), [], `${when}: another workspace was published`);
      assert.equal(
        scenario.host.callsOf('statusBar.update').length,
        statusUpdates,
        `${when}: the status bar must not show another workspace`
      );
    };
    await check('after workspace.changed');
    await mounted.command('graphify.refresh');
    await check('after graphify.refresh');
  });
});

test('S7m: moving the focus to an unlisted workspace publishes its id exactly once', async () => {
  const scenario = buildScenario('S7m', { ...listedAandB, focusedId: WORKSPACE_B });
  await runScenario(scenario, async (mounted) => {
    const posts = mounted.posts.length;
    await mounted.emit('workspace.changed', { context: scenario.focus('wsl-ws') });
    // Orca sends the event again for changes inside the same workspace, such as a new terminal.
    await mounted.emit('workspace.changed', { context: scenario.focus('wsl-ws') });
    assert.deepEqual(publishedIds(mounted, posts), ['wsl-ws'], 'the panel would keep showing the previous workspace');
    const status = scenario.host.callsOf('statusBar.update').at(-1) as { tone?: string };
    assert.equal(status.tone, 'neutral');

    await mounted.emit('workspace.changed', { context: scenario.focus(WORKSPACE_B) });
    assert.deepEqual(publishedIds(mounted, posts), ['wsl-ws', WORKSPACE_B]);
  });
});

/**
 * The focused workspace cannot be read at startup; `makeReadable` changes that, and Orca then sends
 * workspace.changed with the same id. The worker must not take that id for one it already shows.
 */
async function expectPublishedOnceReadable(scenario: Scenario, id: string, makeReadable: () => void): Promise<void> {
  await runScenario(scenario, async (mounted) => {
    const before = await mounted.request('graph.summary', { workspaceId: id });
    assert.equal(before.loaded, false, 'precondition: the focused workspace cannot be read yet');
    const posts = mounted.posts.length;

    makeReadable();
    await mounted.emit('workspace.changed', { context: scenario.focus(id) });
    // A second event for the same workspace must not publish it again.
    await mounted.emit('workspace.changed', { context: scenario.focus(id) });
    const status = scenario.host.callsOf('statusBar.update').at(-1) as { tone?: string; tooltip?: string };
    assert.deepEqual(
      { published: publishedIds(mounted, posts), tone: status.tone, tooltip: status.tooltip },
      { published: [id], tone: 'success', tooltip: 'Graph is up to date' },
      'the panel would stay on the remote-runtime message for a workspace that can now be read'
    );
    const after = await mounted.request('graph.summary', {});
    assert.equal(after.loaded, true, after.error);
    assert.equal(after.workspaceId, id);
    assert.equal(after.stats.nodes, 3);
  });
}

test('S7m: a focused unlisted workspace is published once when workspace.list starts to return it', async () => {
  let listed = false;
  const scenario = buildScenario('S7m', {
    ...listedAandB,
    workspaces: (localDir) => [
      workspaceRow(WORKSPACE_B, `${localDir}-b`, 'local'),
      ...(listed ? [workspaceRow(WORKSPACE_A, localDir, 'local')] : [])
    ]
  });
  await expectPublishedOnceReadable(scenario, WORKSPACE_A, () => {
    listed = true;
  });
});

test('S4: a focused WSL workspace is published once when the distro listing works after a timeout', async () => {
  let answers = false;
  const scenario = buildScenario('S4', {
    distros: { debian: SAMPLE_GRAPH },
    probe: { listDistros: () => (answers ? ['debian'] : new Promise<string[]>(() => {})), timeoutMs: 250 }
  });
  await expectPublishedOnceReadable(scenario, DERIVED_ID, () => {
    answers = true;
  });
});

test('S4: a focused WSL workspace is published once when project.list works after a failure', async () => {
  let fails = true;
  const scenario = buildScenario('S4', { projectListFails: () => fails });
  await expectPublishedOnceReadable(scenario, DERIVED_ID, () => {
    fails = false;
  });
});

// editor.open, chat.targets and agent.launch follow the same id rules as the graph requests.

test('S7m: editor.open with the "none" sentinel opens the file in the focused workspace', async () => {
  const scenario = buildScenario('S7m');
  await runScenario(scenario, async (mounted) => {
    fs.mkdirSync(path.join(scenario.localDir, 'src'));
    fs.writeFileSync(path.join(scenario.localDir, 'src', 'alpha.ts'), 'export const alpha = 1;\n', 'utf8');
    const opened = await mounted.request('editor.open', { workspaceId: 'none', sourceFile: 'src/alpha.ts' });
    assert.equal(opened.opened, true, opened.note);
    assert.deepEqual(scenario.host.callsOf('editor.open'), [{ workspaceId: LOCAL_ID, path: 'src/alpha.ts' }]);
  });
});

test('S7m: editor.open with the "none" sentinel and nothing open says that no workspace is open', async () => {
  await runScenario(buildScenario('S7m', { noFocus: true, workspaces: () => [] }), async (mounted) => {
    const opened = await mounted.request('editor.open', { workspaceId: 'none', sourceFile: 'src/alpha.ts' });
    assert.deepEqual({ opened: opened.opened, note: opened.note }, { opened: false, note: 'No workspace is open' });
  });
});

test('S7m: editor.open for an unlisted id gives the same message as the graph requests', async () => {
  const unlistedFocus = { ...onPlatform('linux'), focusedId: 'wsl-ws' };
  const cases: Array<[ScenarioOptions, string, string]> = [
    [onPlatform('linux'), MISSING_ID, notOpenMessage(MISSING_ID)],
    [onPlatform('linux'), 'ssh:devbox', remoteMessage('ssh:devbox')],
    [unlistedFocus, 'wsl-ws', FOCUSED_RUNTIME_MESSAGE]
  ];
  for (const [options, workspaceId, note] of cases) {
    const scenario = buildScenario('S7m', options);
    await runScenario(scenario, async (mounted) => {
      const opened = await mounted.request('editor.open', { workspaceId, sourceFile: 'src/alpha.ts' });
      assert.deepEqual({ opened: opened.opened, note: opened.note }, { opened: false, note });
      assert.deepEqual(scenario.host.callsOf('editor.open'), []);
    });
  }
});

test('S7m: chat.targets and agent.launch with the "none" sentinel use the focused workspace', async () => {
  const scenario = buildScenario('S7m');
  await runScenario(scenario, async (mounted) => {
    await mounted.request('chat.targets', { workspaceId: 'none' });
    const launched = await mounted.request('agent.launch', { workspaceId: 'none', agent: 'claude', prompt: 'hi' });
    assert.equal(launched.ok, true, launched.error);
    assert.deepEqual(
      {
        agents: scenario.host.callsOf('agents.list'),
        terminals: scenario.host.callsOf('terminal.list'),
        launches: scenario.host.callsOf('agent.launch')
      },
      {
        agents: [{ workspaceId: LOCAL_ID }],
        terminals: [{ workspaceId: LOCAL_ID }],
        launches: [{ workspaceId: LOCAL_ID, agent: 'claude', prompt: 'hi' }]
      },
      'the host must never receive "none" as a workspace id'
    );
  });
});

test('S7m: chat.targets and agent.launch never send "none" to the host when nothing is open', async () => {
  const scenario = buildScenario('S7m', { noFocus: true, workspaces: () => [] });
  await runScenario(scenario, async (mounted) => {
    await mounted.request('chat.targets', { workspaceId: 'none' });
    const launched = await mounted.request('agent.launch', { workspaceId: 'none', agent: 'claude', prompt: 'hi' });
    assert.deepEqual(
      {
        agents: scenario.host.callsOf('agents.list'),
        terminals: scenario.host.callsOf('terminal.list'),
        launches: scenario.host.callsOf('agent.launch'),
        launch: { ok: launched.ok, error: launched.error }
      },
      { agents: [{}], terminals: [], launches: [], launch: { ok: false, error: 'No workspace is open' } }
    );
  });
});

test('S9: a hanging share gives the runtime message within the bound and is not read again', async () => {
  let reads = 0;
  const scenario = buildScenario('S9', {
    probe: {
      readdir: () => {
        reads += 1;
        return new Promise(() => {});
      },
      timeoutMs: 50
    }
  });
  await runScenario(scenario, async (mounted) => {
    await withinMs(2000, expectRuntimeMessage(mounted));
    assert.ok(reads > 0, 'the worker must list distros through the readdir seam');
    const readsAfterFirst = reads;
    await withinMs(2000, expectRuntimeMessage(mounted));
    assert.equal(reads, readsAfterFirst, 'the timed-out listing must be cached');
  });
});

test('S10: graph.sync never runs graphify against the derived path', async () => {
  const scenario = buildScenario('S10');
  await runScenario(scenario, async (mounted) => {
    const loaded = await mounted.request('graph.summary', {});
    assert.equal(loaded.loaded, true, loaded.error ?? 'precondition: the derived graph loads');

    for (const input of [
      { mode: 'update' as const },
      { mode: 'extract' as const },
      { workspaceId: DERIVED_ID, mode: 'update' as const }
    ]) {
      const sync = await mounted.request('graph.sync', input);
      assert.equal(sync.ok, false);
      assert.match(sync.error ?? '', /WSL|runtime/i);
    }
    assert.equal(scenario.graphifyRan(), false, 'graphify must not be spawned for an id-derived path');
  });
});

// The fakes are POSIX scripts named wsl.exe and orca.exe, so these three do nothing on real Windows.
const canFakeWindowsCli = process.platform !== 'win32';

test('S12: a first scan of a WSL workspace runs graphify in the distro and loads the new graph', async () => {
  if (!canFakeWindowsCli) return;
  const scenario = buildScenario('S12', { distros: { debian: null } });
  const cli = installFakeWindowsCli(scenario);
  try {
    await runScenario(scenario, async (mounted) => {
      const sync = await mounted.request('graph.sync', { mode: 'update' });
      assert.equal(sync.ok, true, sync.error);
      assert.equal(sync.mode, 'extract');
      assert.equal(sync.summary?.loaded, true, sync.summary?.error);
      const [call] = cli.calls('wsl.exe');
      assert.deepEqual(call?.slice(0, 5), ['-d', 'debian', '--cd', DERIVED_PATH, '--']);
      assert.equal(scenario.graphifyRan(), false, 'the Windows-side graphify must not run');
    });
  } finally {
    cli.restore();
  }
});

test('S12: chat in a WSL workspace sends to a terminal agent through its terminal, never agent send', async () => {
  if (!canFakeWindowsCli) return;
  const scenario = buildScenario('S12');
  const cli = installFakeWindowsCli(scenario);
  try {
    await runScenario(scenario, async (mounted) => {
      const targets = await mounted.request('chat.targets', { workspaceId: DERIVED_ID });
      assert.deepEqual(
        targets.map((target) => target.id),
        ['orca-cli:terminal:term_agent', 'orca-cli:agent:session_chat', 'orca-cli:terminal:term_shell']
      );
      const sent = await mounted.request('chat.send', { workspaceId: DERIVED_ID, text: '--json', enter: true });
      assert.equal(sent.ok, true, sent.error);
      const chat = await mounted.request('chat.send', {
        workspaceId: DERIVED_ID,
        targetId: 'orca-cli:agent:session_chat',
        text: 'hi',
        enter: true
      });
      assert.equal(chat.ok, true, chat.error);
      const env = ['--environment', 'Debian (WSL)'];
      assert.deepEqual(
        cli.calls('orca.exe').filter((args) => args[1] === 'send'),
        [
          ['terminal', 'send', '--terminal', 'term_agent', '--text=--json', '--enter', ...env, '--json'],
          ['agent', 'send', '--id=session_chat', '--text=hi', ...env, '--json']
        ]
      );
    });
  } finally {
    cli.restore();
  }
});

test('S12: agent.launch in a WSL workspace goes through the Orca CLI, not the host API', async () => {
  if (!canFakeWindowsCli) return;
  const scenario = buildScenario('S12');
  const cli = installFakeWindowsCli(scenario);
  try {
    await runScenario(scenario, async (mounted) => {
      const launched = await mounted.request('agent.launch', { agent: 'claude', prompt: 'go' });
      assert.equal(launched.ok, true, launched.error);
      const [call] = cli.calls('orca.exe').filter((args) => args[1] === 'launch');
      assert.ok(call?.includes(`id:${DERIVED_ID}`));
      assert.ok(call?.includes('--prompt=go'));
      assert.equal(scenario.host.calls.filter((item) => item.method === 'agent.launch').length, 0);
    });
  } finally {
    cli.restore();
  }
});

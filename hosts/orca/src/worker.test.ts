import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, mockHost, mountWorker, test } from 'orca/testing';
// The plugin test loader rejects bare specifiers other than "orca", so mount the esbuild bundle.
import { SERVER_INFO, handleMcpRequest } from '../dist/mcp.mjs';
import * as worker from '../dist/worker.mjs';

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

// Issue #3: workspaces that run in a WSL (or SSH) runtime.

test('issue #3: a focused WSL workspace that workspace.list does not return gets a runtime message, not "No workspace is open"', async () => {
  // On a Windows host whose workspaces all live in the `Debian (WSL)` runtime, Orca's worker
  // `workspace.list` comes back empty while `workspace.readContext` still names the focused one.
  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write', 'storage:own', 'settings:own'],
    settings: { graphPath: 'graphify-out/graph.json', defaultLens: 'map' },
    results: {
      'workspace.readContext': () => ({
        workspaceId: 'wsl-ws',
        branch: 'main',
        displayName: 'repo',
        terminals: []
      }),
      'workspace.list': () => ({ workspaces: [], truncated: false }),
      'project.list': () => ({ projects: [], truncated: false }),
      'statusBar.update': () => ({ ok: true })
    }
  });
  const mounted = await mountWorker(worker, { host, events: ['workspace.changed'] });
  try {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, false);
    assert.notEqual(summary.error, 'No workspace is open');
    assert.match(summary.error ?? '', /runtime|WSL|SSH/i);

    const sync = await mounted.request('graph.sync', { mode: 'update' });
    assert.equal(sync.ok, false);
    assert.notEqual(sync.error, 'No workspace is open to scan.');
    assert.match(sync.error ?? '', /runtime|WSL|SSH/i);
  } finally {
    await mounted.deactivate();
  }
});

test('issue #3: an SSH workspace row reports that its graph is out of the worker\'s reach instead of "run graphify extract"', async () => {
  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write', 'storage:own', 'settings:own'],
    settings: { graphPath: 'graphify-out/graph.json', defaultLens: 'map' },
    results: {
      'workspace.readContext': () => ({
        workspaceId: 'ssh-ws',
        branch: 'main',
        displayName: 'repo',
        terminals: []
      }),
      'workspace.list': () => ({
        workspaces: [
          {
            id: 'ssh-ws',
            kind: 'worktree',
            name: 'repo',
            path: '/home/u/repo',
            branch: 'main',
            hostId: 'ssh:devbox'
          }
        ],
        truncated: false
      }),
      'project.list': () => ({ projects: [], truncated: false }),
      'statusBar.update': () => ({ ok: true })
    }
  });
  const mounted = await mountWorker(worker, { host, events: ['workspace.changed'] });
  try {
    const workspaces = await mounted.request('workspaces.list', {});
    assert.equal(workspaces.length, 1);
    assert.equal(workspaces[0]?.id, 'ssh-ws');
    assert.equal(workspaces[0]?.hasGraph, false);

    const summary = await mounted.request('graph.summary', { workspaceId: 'ssh-ws' });
    assert.equal(summary.loaded, false);
    assert.match(summary.error ?? '', /SSH|remote|runtime/i);

    const sync = await mounted.request('graph.sync', { workspaceId: 'ssh-ws', mode: 'update' });
    assert.equal(sync.ok, false);
    assert.match(sync.error ?? '', /SSH|remote|runtime/i);
  } finally {
    await mounted.deactivate();
  }
});

test('issue #3: a WSL runtime workspace whose path the worker can reach loads graphify-out/graph.json', async () => {
  // Guard: when Orca hands the worker a path it can already read (as a UNC path would be on a
  // Windows host), the runtime hostId must not stop the plugin from loading the graph.
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-orca-wsl-'));
  fs.mkdirSync(path.join(temp, 'graphify-out'), { recursive: true });
  fs.writeFileSync(path.join(temp, 'graphify-out', 'graph.json'), JSON.stringify(SAMPLE_GRAPH), 'utf8');
  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write', 'storage:own', 'settings:own'],
    settings: { graphPath: 'graphify-out/graph.json', defaultLens: 'map' },
    results: {
      'workspace.readContext': () => ({
        workspaceId: 'wsl-ws',
        branch: 'main',
        displayName: 'repo',
        terminals: []
      }),
      'workspace.list': () => ({
        workspaces: [
          {
            id: 'wsl-ws',
            kind: 'worktree',
            name: 'repo',
            path: temp,
            branch: 'main',
            hostId: 'runtime:wsl%3Adebian'
          }
        ],
        truncated: false
      }),
      'project.list': () => ({ projects: [], truncated: false }),
      'statusBar.update': () => ({ ok: true })
    }
  });
  const mounted = await mountWorker(worker, { host, events: ['workspace.changed'] });
  try {
    const workspaces = await mounted.request('workspaces.list', {});
    assert.equal(workspaces[0]?.hasGraph, true);
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, true);
    assert.equal(summary.workspaceId, 'wsl-ws');
    assert.equal(summary.stats.nodes, 3);
  } finally {
    await mounted.deactivate();
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

// Issue #3 follow-up: recover a WSL workspace's path from its `<repoId>::<path>` id.
//
// `workspace.readContext` carries no hostId or path, only `workspaceId`. On Orca 1.4.287+ a WSL
// workspace's id is `<repoId>::<absolute POSIX path>`. When `workspace.list` is empty, the worker
// derives the path from the id, maps it into `\\wsl.localhost\<distro>` on win32 and loads the graph
// read-only. The distro comes from a `project.list` row whose id is the repoId (its hostId), or from
// probing the distros when exactly one of them has the graph file.
//
// The tests run on any OS, so the worker must export a test seam that replaces the platform, the
// distro listing and the distro root (default `\\wsl.localhost\<distro>`):
//
//   __setWslProbeForTests(probe: {
//     platform?: NodeJS.Platform;
//     listDistros?: () => string[];   // used as is, not cached
//     readdir?: (root: string) => Promise<Array<{ name: string; isFile(): boolean }>>;
//                                     // builds one createWslDistroLister({ readdir, timeoutMs }), kept
//                                     // until the next __setWslProbeForTests call
//     distroRoot?: (distro: string, root: string) => string;   // root: the share it was listed under
//     timeoutMs?: number;
//   } | null): void

type WslProbe = {
  platform?: NodeJS.Platform;
  listDistros?: () => string[];
  readdir?: (root: string) => Promise<Array<{ name: string; isFile(): boolean }>>;
  distroRoot?: (distro: string, root: string) => string;
  timeoutMs?: number;
};

function setWslProbe(probe: WslProbe | null): void {
  const fn = (worker as Record<string, unknown>).__setWslProbeForTests;
  assert.equal(typeof fn, 'function', 'worker must export __setWslProbeForTests(probe | null)');
  (fn as (probe: WslProbe | null) => void)(probe);
}

const DERIVED_REPO_ID = '6f1c2a9e-1111-4c1b-9b7a-2f0d5e3c4a10';
const DERIVED_PATH = '/home/nagel/Projects_WSL/repo';
const DERIVED_ID = `${DERIVED_REPO_ID}::${DERIVED_PATH}`;
const ONE_NODE_GRAPH = {
  directed: true,
  graph: { schema_version: '1', graphify_version: '0.1.0' },
  nodes: [{ id: 'only', label: 'only', community: 'core', file_type: 'code', source_file: 'src/only.ts' }],
  links: []
};

/** A fake `\\wsl.localhost` root: `<root>/<distro>/<posix path>/graphify-out/graph.json`. */
function fakeWslRoot(distros: Record<string, object | null>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-orca-wslroot-'));
  for (const [distro, graph] of Object.entries(distros)) {
    const workspaceDir = path.join(root, distro, ...DERIVED_PATH.split('/').filter(Boolean));
    fs.mkdirSync(workspaceDir, { recursive: true });
    if (graph) {
      fs.mkdirSync(path.join(workspaceDir, 'graphify-out'), { recursive: true });
      fs.writeFileSync(path.join(workspaceDir, 'graphify-out', 'graph.json'), JSON.stringify(graph), 'utf8');
    }
  }
  return root;
}

function derivedHost(options: {
  projectList?: () => never;
  workspaceId?: string;
  workspaces?: unknown[];
  projects?: unknown[];
}) {
  return mockHost({
    capabilities: ['workspace:read', 'workspace:write', 'storage:own', 'settings:own'],
    settings: { graphPath: 'graphify-out/graph.json', defaultLens: 'map' },
    results: {
      'workspace.readContext': () => ({
        workspaceId: options.workspaceId ?? DERIVED_ID,
        branch: 'main',
        displayName: 'repo',
        terminals: []
      }),
      'workspace.list': () => ({ workspaces: options.workspaces ?? [], truncated: false }),
      'project.list': options.projectList ?? (() => ({ projects: options.projects ?? [], truncated: false })),
      'statusBar.update': () => ({ ok: true })
    }
  });
}

async function expectRuntimeMessage(mounted: Awaited<ReturnType<typeof mountWorker>>): Promise<void> {
  const summary = await mounted.request('graph.summary', {});
  assert.equal(summary.loaded, false);
  assert.equal(
    summary.error,
    'The focused workspace is open in a remote runtime (WSL or SSH) that this worker cannot reach.'
  );
}

test('issue #3 id fallback: win32 + distro named by the project hostId loads the graph from \\\\wsl.localhost', async () => {
  const root = fakeWslRoot({ debian: SAMPLE_GRAPH, ubuntu: ONE_NODE_GRAPH });
  setWslProbe({
    platform: 'win32',
    listDistros: () => ['debian', 'ubuntu'],
    distroRoot: (distro) => path.join(root, distro)
  });
  const host = derivedHost({
    projects: [{ id: DERIVED_REPO_ID, name: 'repo', kind: 'git', hostId: 'runtime:wsl%3Adebian', path: DERIVED_PATH }]
  });
  const mounted = await mountWorker(worker, { host, events: ['workspace.changed'] });
  try {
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
  } finally {
    await mounted.deactivate();
    setWslProbe(null);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('issue #3 id fallback: win32 + unknown distro loads the graph when exactly one distro has it', async () => {
  const root = fakeWslRoot({ Debian: SAMPLE_GRAPH, Ubuntu: null });
  setWslProbe({
    platform: 'win32',
    listDistros: () => ['Debian', 'Ubuntu'],
    distroRoot: (distro) => path.join(root, distro)
  });
  const mounted = await mountWorker(worker, { host: derivedHost({}), events: ['workspace.changed'] });
  try {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, true, summary.error ?? 'expected the derived graph to load');
    assert.equal(summary.workspaceId, DERIVED_ID);
    assert.equal(summary.stats.nodes, 3);
  } finally {
    await mounted.deactivate();
    setWslProbe(null);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('issue #3 id fallback: keeps the runtime message when no distro is known or listable', async () => {
  const root = fakeWslRoot({ debian: SAMPLE_GRAPH });
  setWslProbe({ platform: 'win32', listDistros: () => [], distroRoot: (distro) => path.join(root, distro) });
  const mounted = await mountWorker(worker, { host: derivedHost({}), events: ['workspace.changed'] });
  try {
    await expectRuntimeMessage(mounted);
  } finally {
    await mounted.deactivate();
    setWslProbe(null);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('issue #3 id fallback: keeps the runtime message when the derived path is unreachable or ambiguous', async () => {
  const missing = fakeWslRoot({ debian: null });
  const ambiguous = fakeWslRoot({ Debian: SAMPLE_GRAPH, Ubuntu: ONE_NODE_GRAPH });
  try {
    for (const [root, distros] of [
      [missing, ['debian']],
      [ambiguous, ['Debian', 'Ubuntu']]
    ] as const) {
      setWslProbe({ platform: 'win32', listDistros: () => [...distros], distroRoot: (distro) => path.join(root, distro) });
      const mounted = await mountWorker(worker, { host: derivedHost({}), events: ['workspace.changed'] });
      try {
        await expectRuntimeMessage(mounted);
      } finally {
        await mounted.deactivate();
      }
    }
  } finally {
    setWslProbe(null);
    fs.rmSync(missing, { recursive: true, force: true });
    fs.rmSync(ambiguous, { recursive: true, force: true });
  }
});

test('issue #3 id fallback: keeps the runtime message for ids it cannot parse and off win32', async () => {
  const root = fakeWslRoot({ debian: SAMPLE_GRAPH });
  try {
    for (const workspaceId of ['wsl-ws', `${DERIVED_REPO_ID}::C:\\code\\repo`, `${DERIVED_REPO_ID}::home/nagel/repo`]) {
      setWslProbe({ platform: 'win32', listDistros: () => ['debian'], distroRoot: (distro) => path.join(root, distro) });
      const mounted = await mountWorker(worker, { host: derivedHost({ workspaceId }), events: ['workspace.changed'] });
      try {
        await expectRuntimeMessage(mounted);
      } finally {
        await mounted.deactivate();
      }
    }
    setWslProbe({ platform: 'linux', listDistros: () => ['debian'], distroRoot: (distro) => path.join(root, distro) });
    const mounted = await mountWorker(worker, { host: derivedHost({}), events: ['workspace.changed'] });
    try {
      await expectRuntimeMessage(mounted);
    } finally {
      await mounted.deactivate();
    }
  } finally {
    setWslProbe(null);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('issue #3 id fallback: never used for an SSH project, even when a distro has the same path', async () => {
  const root = fakeWslRoot({ debian: SAMPLE_GRAPH });
  setWslProbe({ platform: 'win32', listDistros: () => ['debian'], distroRoot: (distro) => path.join(root, distro) });
  const host = derivedHost({
    projects: [{ id: DERIVED_REPO_ID, name: 'repo', kind: 'git', hostId: 'ssh:devbox', path: DERIVED_PATH }]
  });
  const mounted = await mountWorker(worker, { host, events: ['workspace.changed'] });
  try {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, false);
    assert.match(summary.error ?? '', /SSH|remote|runtime/i);
    const sync = await mounted.request('graph.sync', { mode: 'update' });
    assert.equal(sync.ok, false);
  } finally {
    await mounted.deactivate();
    setWslProbe(null);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('issue #3 id fallback: a listed local workspace with a `::` id still loads from its listed path', async () => {
  const root = fakeWslRoot({ debian: ONE_NODE_GRAPH });
  const local = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-orca-local-'));
  fs.mkdirSync(path.join(local, 'graphify-out'), { recursive: true });
  fs.writeFileSync(path.join(local, 'graphify-out', 'graph.json'), JSON.stringify(SAMPLE_GRAPH), 'utf8');
  setWslProbe({ platform: 'win32', listDistros: () => ['debian'], distroRoot: (distro) => path.join(root, distro) });
  const host = derivedHost({
    workspaces: [{ id: DERIVED_ID, kind: 'worktree', name: 'repo', path: local, branch: 'main', hostId: 'local' }]
  });
  const mounted = await mountWorker(worker, { host, events: ['workspace.changed'] });
  try {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, true);
    assert.equal(summary.workspaceId, DERIVED_ID);
    assert.equal(summary.stats.nodes, 3, 'must read the listed path, not the id-derived one');
  } finally {
    await mounted.deactivate();
    setWslProbe(null);
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(local, { recursive: true, force: true });
  }
});

test('issue #3 id fallback: graph.sync never runs graphify against the derived path', async () => {
  const root = fakeWslRoot({ debian: SAMPLE_GRAPH });
  // A fake graphify on PATH that leaves a marker if it is ever spawned.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-orca-bin-'));
  const marker = path.join(bin, 'ran');
  const script = path.join(bin, process.platform === 'win32' ? 'graphify.cmd' : 'graphify');
  fs.writeFileSync(
    script,
    process.platform === 'win32' ? `@echo off\r\necho ran> "${marker}"\r\n` : `#!/bin/sh\necho ran > "${marker}"\n`,
    'utf8'
  );
  fs.chmodSync(script, 0o755);
  const previousPath = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${previousPath ?? ''}`;
  setWslProbe({ platform: 'win32', listDistros: () => ['debian'], distroRoot: (distro) => path.join(root, distro) });
  const mounted = await mountWorker(worker, { host: derivedHost({}), events: ['workspace.changed'] });
  try {
    const loaded = await mounted.request('graph.summary', {});
    assert.equal(loaded.loaded, true, loaded.error ?? 'precondition: the derived graph loads');

    for (const input of [{ mode: 'update' as const }, { mode: 'extract' as const }, { workspaceId: DERIVED_ID, mode: 'update' as const }]) {
      const sync = await mounted.request('graph.sync', input);
      assert.equal(sync.ok, false);
      assert.match(sync.error ?? '', /WSL|runtime/i);
    }
    assert.equal(fs.existsSync(marker), false, 'graphify must not be spawned for an id-derived path');
  } finally {
    await mounted.deactivate();
    setWslProbe(null);
    process.env.PATH = previousPath;
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(bin, { recursive: true, force: true });
  }
});

test('issue #3 id fallback: a distro listed only under \\\\wsl$\\ loads its graph from that share, listed once', async () => {
  const localhostRoot = fakeWslRoot({ Debian: ONE_NODE_GRAPH });
  const legacyRoot = fakeWslRoot({ Debian: SAMPLE_GRAPH });
  const reads: string[] = [];
  setWslProbe({
    platform: 'win32',
    readdir: async (root) => {
      reads.push(root);
      if (root !== '\\\\wsl$\\') throw new Error('ENOENT');
      return [{ name: 'Debian', isFile: () => false }];
    },
    distroRoot: (distro, root) => path.join(root === '\\\\wsl$\\' ? legacyRoot : localhostRoot, distro)
  });
  const mounted = await mountWorker(worker, { host: derivedHost({}), events: ['workspace.changed'] });
  try {
    const summary = await mounted.request('graph.summary', {});
    assert.equal(summary.loaded, true, summary.error ?? 'expected the derived graph to load');
    assert.equal(summary.stats.nodes, 3, 'must read the \\\\wsl$\\ share the distro was listed under');
    await mounted.request('graph.summary', {});
    assert.deepEqual(reads, ['\\\\wsl.localhost\\', '\\\\wsl$\\'], 'later calls must reuse the cached listing');
  } finally {
    await mounted.deactivate();
    setWslProbe(null);
    fs.rmSync(localhostRoot, { recursive: true, force: true });
    fs.rmSync(legacyRoot, { recursive: true, force: true });
  }
});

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

test('issue #3 id fallback: a hanging share gives the runtime message within the bound and is not read again', async () => {
  let reads = 0;
  setWslProbe({
    platform: 'win32',
    readdir: () => {
      reads += 1;
      return new Promise(() => {});
    },
    timeoutMs: 50
  });
  const mounted = await withinMs(
    2000,
    mountWorker(worker, { host: derivedHost({}), events: ['workspace.changed'] })
  );
  try {
    await withinMs(2000, expectRuntimeMessage(mounted));
    assert.ok(reads > 0, 'the worker must list distros through the readdir seam');
    const readsAfterFirst = reads;
    await withinMs(2000, expectRuntimeMessage(mounted));
    assert.equal(reads, readsAfterFirst, 'the timed-out listing must be cached');
  } finally {
    await mounted.deactivate();
    setWslProbe(null);
  }
});

test('issue #3 id fallback: a failing project.list keeps the runtime message and never probes WSL', async () => {
  // Without project.list the host is unknown because of an error: it may well be an SSH project.
  const root = fakeWslRoot({ debian: SAMPLE_GRAPH });
  let listings = 0;
  setWslProbe({
    platform: 'win32',
    listDistros: () => {
      listings += 1;
      return ['debian'];
    },
    distroRoot: (distro) => path.join(root, distro)
  });
  const host = derivedHost({
    projectList: () => {
      throw new Error('project.list failed');
    }
  });
  const mounted = await mountWorker(worker, { host, events: ['workspace.changed'] });
  try {
    await expectRuntimeMessage(mounted);
    assert.equal(listings, 0, 'WSL distros must not be listed when project.list failed');
  } finally {
    await mounted.deactivate();
    setWslProbe(null);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

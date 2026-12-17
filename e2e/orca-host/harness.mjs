// Real headless Orca host and a paired remote runtime. Contract: ./harness.d.mts.
import { execFile, execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const composeFile = path.join(here, 'compose.yml');
const versionFile = path.resolve(here, '../../.github/orca-version.json');

/** Absolute path of the git fixture inside the container. It must not exist on the runner. */
const REMOTE_REPO = '/home/dev/repo';

const HOST_READY_MS = 90_000;
const REMOTE_READY_MS = 180_000;
const WORKSPACE_WAIT_MS = 60_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

/** @type {Map<string, { child: import('node:child_process').ChildProcess, staged: string[], bin: string }>} */
const hosts = new Map();
/** @type {Map<string, { project: string, composeEnv: NodeJS.ProcessEnv, containerId?: string }>} */
const remotes = new Map();

const SHUTDOWN_MS = 25_000;

class HarnessError extends Error {
  constructor(message, options) {
    super(redact(message), options);
    this.name = 'HarnessError';
  }
}

function redact(text) {
  return String(text)
    .replace(/orca:\/\/pair\?[^\s"'\\]+/gi, 'orca://pair?[redacted]')
    .replace(/orca%3A%2F%2Fpair%3F[^\s"'\\&]+/gi, 'orca%3A%2F%2Fpair%3F[redacted]')
    .replace(/(--approve\s+)ap1-[0-9a-f]+/gi, '$1[redacted]')
    .replace(/Fingerprint:\s*\S+/gi, 'Fingerprint: [redacted]')
    .replace(/\bap1-[0-9a-f]+\b/gi, '[redacted]')
    .replace(/(pairing[-_ ]?code["']?\s*[:=]\s*["']?)[^\s"']+/gi, '$1[redacted]');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hostEnv(dataDir) {
  // The orca launcher follows ORCA_CLI_COMMAND when it is set and would talk
  // to the user's own Orca. Drop every ORCA_* variable, then pin this profile.
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value !== 'string' || key.startsWith('ORCA_')) continue;
    env[key] = value;
  }
  env.ORCA_USER_DATA_PATH = dataDir;
  return env;
}

function resolveOrcaBin() {
  const found = execFileSync('which', ['orca'], { encoding: 'utf8' }).trim();
  if (!found) throw new HarnessError('orca was not found on PATH');
  return fs.realpathSync(found);
}

function allocatePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
    server.on('error', reject);
  });
}

function exec(file, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      {
        env: opts.env,
        cwd: opts.cwd,
        timeout: opts.timeout ?? 120_000,
        maxBuffer: 16 * 1024 * 1024,
        killSignal: 'SIGKILL',
      },
      (error, stdout, stderr) => {
        if (error && (error.killed || error.signal)) {
          reject(new HarnessError(`${path.basename(file)} timed out`));
          return;
        }
        resolve({
          // execFile reports the numeric status on error.code. error.status is undefined.
          exitCode: error ? (typeof error.code === 'number' ? error.code : 1) : 0,
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? ''),
        });
      }
    );
  });
}

function parseJson(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    // stdout can carry a banner before the JSON object
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
}

function extractReady(text) {
  const marker = text.indexOf('orca_server_ready');
  if (marker < 0) return null;
  const start = text.lastIndexOf('{', marker);
  if (start < 0) return null;
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, index + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

async function orca(host, args, { allowExit = [0], timeout = 120_000 } = {}) {
  const result = await exec(host.bin, args, { env: host.env, timeout });
  const payload = parseJson(result.stdout);
  if (!allowExit.includes(result.exitCode)) {
    const detail = payload?.error?.message || result.stderr || result.stdout || 'no output';
    const command = args.slice(0, 3).join(' ');
    throw new HarnessError(`orca ${command} failed (${result.exitCode}): ${detail}`);
  }
  return { exitCode: result.exitCode, payload };
}

function killChildGroup(child) {
  if (!child?.pid) return;
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    try {
      child.kill('SIGKILL');
    } catch {
      // already gone
    }
  }
}

function stopChild(child) {
  // A signaled child can keep exitCode null while signalCode is set. Waiting
  // on a later 'exit' event then never settles, and teardown never reaches
  // the rest of the handles. The leader's exit does not reap grandchildren,
  // which keep writing the data dir, so the group is killed either way.
  if (!child) return Promise.resolve();
  if (child.exitCode != null || child.signalCode != null) {
    killChildGroup(child);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      resolve();
    };
    const killTimer = setTimeout(() => {
      killChildGroup(child);
      finish();
    }, 5_000);
    child.once('exit', finish);
    child.once('error', finish);
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      try {
        child.kill('SIGTERM');
      } catch {
        finish();
      }
    }
  });
}

function killRegisteredHosts() {
  for (const { child } of hosts.values()) killChildGroup(child);
}

function registeredHandles() {
  /** @type {Array<Record<string, unknown>>} */
  const handles = [];
  for (const [dataDir, meta] of hosts) {
    handles.push({ bin: meta.bin, dataDir, port: 0, env: {} });
  }
  const seen = new Set();
  for (const record of remotes.values()) {
    if (seen.has(record.project)) continue;
    seen.add(record.project);
    handles.push({
      containerId: record.containerId || '',
      project: record.project,
      port: 0,
      pairingCode: '',
      repoPath: REMOTE_REPO,
    });
  }
  return handles;
}

let shuttingDown = false;

async function shutdownRegistered(exitCode) {
  if (shuttingDown) {
    process.exit(exitCode);
    return;
  }
  shuttingDown = true;
  const handles = registeredHandles();
  let timer;
  const limit = new Promise((resolve) => {
    timer = setTimeout(resolve, SHUTDOWN_MS);
  });
  try {
    await Promise.race([teardown(...handles), limit]);
  } catch {
    // Still exit. The limit, or a teardown error, must not leave the process running.
  } finally {
    clearTimeout(timer);
    killRegisteredHosts();
  }
  process.exit(exitCode);
}

// Detached serve survives the test process. `exit` can only kill; signals get a bounded teardown.
process.on('exit', killRegisteredHosts);
process.on('SIGINT', () => {
  void shutdownRegistered(130);
});
process.on('SIGTERM', () => {
  void shutdownRegistered(143);
});

async function waitForHostReady(child, readStdout, port) {
  const deadline = Date.now() + HOST_READY_MS;
  while (Date.now() < deadline) {
    if (child.exitCode != null || child.signalCode != null) {
      const how = child.signalCode != null ? `signal ${child.signalCode}` : `code ${child.exitCode}`;
      throw new HarnessError(`orca serve exited (${how}) before it was ready`);
    }
    const ready = extractReady(readStdout());
    if (ready) {
      const endpoint = String(ready.endpoint ?? '');
      if (!endpoint.includes(`127.0.0.1:${port}`)) {
        throw new HarnessError(`orca serve bound ${endpoint}, expected 127.0.0.1:${port}`);
      }
      return;
    }
    await sleep(200);
  }
  throw new HarnessError('orca serve did not become ready');
}

async function startHostOnPort(bin, port) {
  const dataDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'orca-e2e-host-'));
  const env = hostEnv(dataDir);
  const child = spawn(
    bin,
    ['serve', '--bind', '127.0.0.1', '--refuse-public', '--port', String(port), '--json'],
    { env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  hosts.set(dataDir, { child, staged: [], bin });
  child.on('error', () => {
    // spawn failures also reject waitForHostReady via the exit path
  });
  let stdout = '';
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
  });
  child.stderr.on('data', () => {
    // serve logs the updater and a pairing URL here; never forward them
  });
  try {
    await waitForHostReady(child, () => stdout, port);
  } catch (error) {
    await stopChild(child);
    hosts.delete(dataDir);
    await removeTree(dataDir);
    throw error;
  }
  return { bin, dataDir, port, env };
}

export async function startHost(opts = {}) {
  const bin = resolveOrcaBin();
  if (opts.port != null) return startHostOnPort(bin, opts.port);
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await startHostOnPort(bin, await allocatePort());
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function readOrcaPin() {
  const pin = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
  if (typeof pin.version !== 'string' || !/^\d+\.\d+\.\d+/.test(pin.version)) {
    throw new HarnessError(`invalid Orca version pin in ${versionFile}`);
  }
  if (typeof pin.serverSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(pin.serverSha256)) {
    throw new HarnessError(`invalid serverSha256 pin in ${versionFile}`);
  }
  return pin;
}

function composeArgs(project, ...rest) {
  return ['compose', '-f', composeFile, '--project-directory', here, '-p', project, ...rest];
}

async function waitForPairing(containerId, port) {
  const deadline = Date.now() + REMOTE_READY_MS;
  let logs = '';
  while (Date.now() < deadline) {
    const inspected = await exec('docker', ['inspect', '-f', '{{.State.Status}} {{.State.ExitCode}}', containerId]);
    const state = inspected.stdout.trim();
    const logged = await exec('docker', ['logs', containerId]);
    logs = `${logged.stdout}\n${logged.stderr}`;
    const ready = extractReady(logs);
    if (ready) {
      const url = ready.pairing?.url;
      if (typeof url !== 'string' || !url.startsWith('orca://pair?')) {
        throw new HarnessError('remote runtime became ready without a pairing url');
      }
      const endpoint = String(ready.advertisedEndpoint || ready.endpoint || '');
      if (!endpoint.includes(`127.0.0.1:${port}`)) {
        throw new HarnessError(`remote runtime advertised ${endpoint}, expected 127.0.0.1:${port}`);
      }
      return url;
    }
    if (state.startsWith('exited') || state.startsWith('dead')) {
      throw new HarnessError(`remote runtime ${state}\n${redact(logs).slice(-1500)}`);
    }
    await sleep(500);
  }
  throw new HarnessError(`remote runtime did not become ready\n${redact(logs).slice(-1500)}`);
}

export async function startRemoteRuntime(opts) {
  if (!opts || typeof opts.withGraph !== 'boolean') {
    throw new HarnessError('startRemoteRuntime requires { withGraph: boolean }');
  }
  if (fs.existsSync(REMOTE_REPO)) {
    throw new HarnessError(`${REMOTE_REPO} exists on this machine; the remote fixture must be absent on the runner`);
  }
  const port = await allocatePort();
  const pin = readOrcaPin();
  const project = `graphifye2e${crypto.randomBytes(4).toString('hex')}`;
  const composeEnv = {
    ...process.env,
    ORCA_VERSION: pin.version,
    ORCA_PORT: String(port),
    SERVER_SHA256: pin.serverSha256,
    WITH_GRAPH: opts.withGraph ? 'true' : 'false',
  };
  // Registered before `up` so a timeout or a non-zero build still has the env
  // compose.yml requires for `down` (ORCA_VERSION, ORCA_PORT, SERVER_SHA256).
  const record = { project, composeEnv };
  remotes.set(project, record);
  let containerId = '';
  try {
    const up = await exec('docker', composeArgs(project, 'up', '-d', '--build'), {
      env: composeEnv,
      timeout: 8 * 60_000,
    });
    if (up.exitCode !== 0) {
      throw new HarnessError(
        `docker compose up failed\n${redact(up.stderr).slice(-2000)}\n${redact(up.stdout).slice(-500)}`
      );
    }
    const listed = await exec('docker', composeArgs(project, 'ps', '-q', 'remote-runtime'), { env: composeEnv });
    containerId = listed.stdout.trim();
    if (!containerId) {
      throw new HarnessError('docker compose did not report a remote-runtime container');
    }
    record.containerId = containerId;
    remotes.set(containerId, record);
    const pairingCode = await waitForPairing(containerId, port);
    return { containerId, port, pairingCode, repoPath: REMOTE_REPO };
  } catch (error) {
    const afterTimeout = error instanceof Error && /\btimed out\b/.test(error.message);
    const cleanupError = await releaseRemote(record, containerId, { afterTimeout });
    if (cleanupError) {
      const primary = error instanceof Error ? error : new HarnessError(String(error));
      throw new AggregateError([primary, cleanupError], redact(`${primary.message}; ${cleanupError.message}`));
    }
    throw error;
  }
}

export async function pairRemote(host, remote, name) {
  const { payload } = await orca(host, [
    'environment',
    'add',
    '--name',
    name,
    '--pairing-code',
    remote.pairingCode,
    '--json',
  ]);
  const environment = payload?.result?.environment;
  if (!environment?.id) throw new HarnessError('environment add did not return an environment id');
  return { environmentId: environment.id, name: environment.name ?? name };
}

function workspaceIdsFromRow(row) {
  // The two forms are not interchangeable. `id` is `<repoId>::<path>`.
  // The plugin lists `identity:` plus identity.key. Never substitute one for the other.
  const workspaceId = row?.id;
  const key = row?.identity?.key;
  if (typeof workspaceId !== 'string' || !workspaceId.includes('::')) {
    throw new HarnessError('worktree list row did not include a <repoId>::<path> workspace id');
  }
  if (typeof key !== 'string' || key.length === 0 || key.startsWith('identity:')) {
    throw new HarnessError('worktree list row did not include an identity key');
  }
  return { workspaceId, listedWorkspaceId: `identity:${key}` };
}

async function waitForWorkspace(host, repoId, environment) {
  const deadline = Date.now() + WORKSPACE_WAIT_MS;
  let lastDetail = 'worktree list returned no rows';
  while (Date.now() < deadline) {
    const args = ['worktree', 'list', '--repo', `id:${repoId}`, '--json'];
    if (environment) args.push('--environment', environment);
    const listed = await orca(host, args, { allowExit: [0, 1] });
    const rows = listed.payload?.result?.worktrees;
    if (listed.exitCode === 0 && Array.isArray(rows) && rows.length > 0) {
      const main = rows.find((row) => row.isMainWorktree) ?? rows[0];
      return workspaceIdsFromRow(main);
    }
    lastDetail = listed.payload?.error?.message || lastDetail;
    await sleep(400);
  }
  throw new HarnessError(`workspace for repo ${repoId} was not listed: ${lastDetail}`);
}

export async function addRepo(host, opts) {
  const args = ['repo', 'add', '--path', opts.path, '--kind', opts.kind ?? 'git', '--json'];
  if (opts.environment) args.push('--environment', opts.environment);
  const { payload } = await orca(host, args);
  const repoId = payload?.result?.repo?.id;
  if (typeof repoId !== 'string' || repoId.length === 0) {
    throw new HarnessError('repo add did not return a repo id');
  }
  const ids = await waitForWorkspace(host, repoId, opts.environment);
  return { repoId, workspaceId: ids.workspaceId, listedWorkspaceId: ids.listedWorkspaceId };
}

function errorCode(result) {
  return result.payload?.error?.code;
}

function isInvalid(result) {
  return result.exitCode === 2 || errorCode(result) === 'plugin_invalid';
}

function isReady(result) {
  return result.exitCode === 0 && result.payload?.ok === true && typeof result.payload.result?.pluginKey === 'string';
}

function isApproval(result) {
  const code = errorCode(result);
  if (result.exitCode === 3 || code === 'approval_required' || code === 'approval_stale') return true;
  return /Fingerprint:\s*\S+/i.test(String(result.payload?.error?.message || ''));
}

function fingerprintOf(payload) {
  const data = payload?.error?.data ?? {};
  if (typeof data.approveFlag === 'string') {
    const match = /^--approve\s+(\S+)$/.exec(data.approveFlag.trim());
    if (match) return match[1];
  }
  const fromMessage = /Fingerprint:\s*(\S+)/i.exec(String(payload?.error?.message || ''));
  if (fromMessage) return fromMessage[1];
  if (typeof data.fingerprint === 'string' && data.fingerprint.length > 0) return data.fingerprint;
  throw new HarnessError('approval_required result did not include an approve fingerprint');
}

async function loadOnce(host, dir) {
  const first = await orca(host, ['plugin', 'dev', 'load', dir, '--json'], { allowExit: [0, 2, 3] });
  if (isInvalid(first)) return { invalid: true };
  if (isReady(first)) return { pluginKey: first.payload.result.pluginKey };
  if (isApproval(first)) {
    const fingerprint = fingerprintOf(first.payload);
    const second = await orca(host, ['plugin', 'dev', 'load', dir, '--json', '--approve', fingerprint], {
      allowExit: [0, 2, 3],
    });
    if (isInvalid(second)) return { invalid: true };
    if (isReady(second)) return { pluginKey: second.payload.result.pluginKey };
    throw new HarnessError(`plugin dev load --approve failed (${second.exitCode})`);
  }
  throw new HarnessError(`plugin dev load failed (${first.exitCode}): ${first.payload?.error?.message || 'unknown error'}`);
}

async function stagePlugin(repoRoot) {
  const staged = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'graphify-plugin-'));
  await fs.promises.copyFile(path.join(repoRoot, 'orca-plugin.json'), path.join(staged, 'orca-plugin.json'));
  await fs.promises.cp(path.join(repoRoot, 'assets'), path.join(staged, 'assets'), { recursive: true });
  const distDest = path.join(staged, 'hosts', 'orca', 'dist');
  await fs.promises.mkdir(path.dirname(distDest), { recursive: true });
  await fs.promises.cp(path.join(repoRoot, 'hosts', 'orca', 'dist'), distDest, { recursive: true });
  return staged;
}

export async function loadPlugin(host, dir) {
  const absolute = path.resolve(dir);
  let outcome = await loadOnce(host, absolute);
  if (outcome.invalid) {
    // Repo-root dev load fails plugin_invalid once node_modules/.bin contains
    // the baseline-browser-mapping symlink. A copy of the manifest, dist and
    // assets is what the host actually runs.
    const staged = await stagePlugin(absolute);
    const meta = hosts.get(host.dataDir);
    if (meta) meta.staged.push(staged);
    outcome = await loadOnce(host, staged);
    if (outcome.invalid) {
      throw new HarnessError('staged plugin copy is still plugin_invalid');
    }
  }
  return { pluginKey: outcome.pluginKey };
}

export async function request(host, pluginKey, handler, data, opts) {
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const args = ['plugin', 'dev', 'request', pluginKey, handler, '--timeout-ms', String(timeoutMs), '--json'];
  if (data !== undefined) args.push('--data', JSON.stringify(data));
  const { payload } = await orca(host, args, { timeout: Math.min(timeoutMs + 15_000, 150_000) });
  if (!payload?.ok) {
    throw new HarnessError(payload?.error?.message || 'plugin dev request failed');
  }
  const body = payload.result;
  if (body && typeof body === 'object' && 'pluginKey' in body && 'result' in body) return body.result;
  return body;
}

async function teardownHost(handle) {
  const meta = hosts.get(handle.dataDir);
  hosts.delete(handle.dataDir);
  if (meta) await stopChild(meta.child);
  for (const dir of meta?.staged ?? []) {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
  await removeTree(handle.dataDir);
}

function removeTree(dir) {
  return fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

async function composeDown(record) {
  const down = await exec('docker', composeArgs(record.project, 'down', '--remove-orphans', '-v'), {
    env: record.composeEnv,
    timeout: 60_000,
  });
  if (down.exitCode !== 0) {
    throw new HarnessError(
      `docker compose down failed for ${record.project} (${down.exitCode})\n${redact(down.stderr).slice(-1500)}`
    );
  }
}

async function removeProjectContainers(project) {
  const listed = await exec(
    'docker',
    ['ps', '-aq', '--filter', `label=com.docker.compose.project=${project}`],
    { timeout: 30_000 }
  );
  if (listed.exitCode !== 0) {
    throw new HarnessError(
      `docker ps failed for ${project} (${listed.exitCode})\n${redact(listed.stderr).slice(-500)}`
    );
  }
  const ids = listed.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (ids.length === 0) return;
  const removed = await exec('docker', ['rm', '-f', ...ids], { timeout: 30_000 });
  const detail = `${removed.stderr}\n${removed.stdout}`;
  if (removed.exitCode !== 0 && !/no such container/i.test(detail)) {
    throw new HarnessError(`docker rm failed for ${project}: ${redact(detail).slice(-500)}`);
  }
}

async function releaseRemote(record, containerId, opts = {}) {
  remotes.delete(record.project);
  if (containerId) remotes.delete(containerId);
  /** @type {Error[]} */
  const errors = [];
  try {
    await composeDown(record);
  } catch (error) {
    errors.push(error instanceof Error ? error : new HarnessError(String(error)));
  }
  try {
    // `up` can be killed while Docker is still creating the container, so it
    // shows up after `down`. Sweep the project label, and once more after a
    // short delay when the kill was a timeout.
    await removeProjectContainers(record.project);
    if (opts.afterTimeout) {
      await sleep(500);
      await removeProjectContainers(record.project);
    }
  } catch (error) {
    errors.push(error instanceof Error ? error : new HarnessError(String(error)));
  }
  if (containerId) {
    let removed;
    try {
      removed = await exec('docker', ['rm', '-f', containerId], { timeout: 30_000 });
    } catch (error) {
      errors.push(error instanceof Error ? error : new HarnessError(String(error)));
      removed = null;
    }
    if (removed) {
      const detail = `${removed.stderr}\n${removed.stdout}`;
      if (removed.exitCode !== 0 && !/no such container/i.test(detail)) {
        errors.push(new HarnessError(`docker rm failed for ${containerId}: ${redact(detail).slice(-500)}`));
      }
    }
  }
  if (errors.length === 1) return errors[0];
  if (errors.length > 1) {
    return new AggregateError(errors, redact(errors.map((error) => error.message).join('; ')));
  }
  return null;
}

async function teardownRemote(handle) {
  const containerId = typeof handle.containerId === 'string' ? handle.containerId : '';
  const record = (containerId && remotes.get(containerId)) || remotes.get(handle.project);
  const failure = record ? await releaseRemote(record, containerId) : null;
  if (!record && containerId) {
    const removed = await exec('docker', ['rm', '-f', containerId], { timeout: 30_000 });
    const detail = `${removed.stderr}\n${removed.stdout}`;
    if (removed.exitCode !== 0 && !/no such container/i.test(detail)) {
      throw new HarnessError(`docker rm failed for ${containerId}: ${redact(detail).slice(-500)}`);
    }
  }
  if (failure) throw failure;
}

function isRemoteHandle(handle) {
  return Boolean(handle && typeof handle.containerId === 'string');
}

function isHostHandle(handle) {
  return Boolean(handle && typeof handle.dataDir === 'string' && typeof handle.bin === 'string');
}

export async function teardown(...handles) {
  const results = await Promise.allSettled(
    handles.filter(Boolean).map(async (handle) => {
      if (isRemoteHandle(handle)) await teardownRemote(handle);
      else if (isHostHandle(handle)) await teardownHost(handle);
    })
  );
  const errors = results
    .filter((result) => result.status === 'rejected')
    .map((result) => (result.reason instanceof Error ? result.reason : new HarnessError(String(result.reason))));
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) {
    throw new AggregateError(errors, redact(errors.map((error) => error.message).join('; ')));
  }
}

// Behaviour of the setup-orca action (issue #11). Each test runs the real `run`
// script of a step from action.yml, whether it is inline or calls a script
// through $GITHUB_ACTION_PATH. A `curl` wrapper sends the GitHub URLs to a local
// server, so curl's own retry rules apply and nothing touches the network.
// Nothing is installed: the "Install Orca" step is not run.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ACTION_DIR = path.join(ROOT, '.github/actions/setup-orca');
const RESOLVE = 'Resolve Orca version and expected SHA-256';
const DOWNLOAD = 'Download and verify Orca package';
const LOCATE = 'Locate Orca CLI, add to PATH, and smoke-check';

const VERSION = '9.8.7';
const DEB = `orca-ide_${VERSION}_amd64.deb`;
const SERVER = 'orca-server-linux-x64.tar.gz';
const API_PATH = '/api/repos/stablyai/orca/releases/latest';
const downloadPath = (asset) => `/web/stablyai/orca/releases/download/v${VERSION}/${asset}`;

// Starts with the magic bytes of a .deb (an ar archive) but is not installable.
const DEB_BYTES = Buffer.from('!<arch>\ndebian-binary   fixture');
const HTML = '<!DOCTYPE html><html><body>Unicorn!</body></html>';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const DEB_SHA = sha256(DEB_BYTES);
const SERVER_SHA = sha256('server');

const releaseAsset = (name, sha) => ({ name, state: 'uploaded', size: 1, digest: `sha256:${sha}` });
const release = (overrides = {}) =>
  JSON.stringify({
    tag_name: `v${VERSION}`,
    body: 'notes',
    assets: [releaseAsset(DEB, DEB_SHA), releaseAsset(SERVER, SERVER_SHA)],
    ...overrides,
  });

/** A response that drops the connection before sending anything. */
const DROP = Symbol('drop');

/**
 * Serves `routes`: path -> list of responses, one per request, the last repeating.
 * A response is a body (sent with status 200) or DROP. Other paths get a 404.
 */
async function startServer(t, routes) {
  const hits = {};
  const server = http.createServer((req, res) => {
    hits[req.url] = (hits[req.url] ?? 0) + 1;
    const responses = routes[req.url];
    if (!responses) {
      res.writeHead(404).end('Not Found');
      return;
    }
    const response = responses[Math.min(hits[req.url], responses.length) - 1];
    if (response === DROP) req.socket.destroy();
    else res.writeHead(200).end(response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { hits, url: `http://127.0.0.1:${server.address().port}` };
}

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-orca-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeExecutable(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, { mode: 0o755 });
}

/** Runs one step of the action. `context` holds the values of its ${{ }} expressions. */
async function runStep(name, { temp, serverUrl = 'http://127.0.0.1:9', context }) {
  const action = parse(fs.readFileSync(path.join(ACTION_DIR, 'action.yml'), 'utf8'));
  const step = action.runs.steps.find((candidate) => candidate.name === name);
  assert.ok(step?.run, `action.yml: step "${name}" with a run script missing`);

  const values = {
    'github.token': 'test-token',
    'github.action_path': ACTION_DIR,
    'github.workspace': ROOT,
    'runner.temp': temp,
    ...context,
  };
  const evaluate = (text) =>
    String(text).replace(/\$\{\{\s*(.*?)\s*\}\}/g, (_, expression) => {
      assert.ok(expression in values, `step "${name}": no test value for \${{ ${expression} }}`);
      return values[expression];
    });

  const bin = path.join(temp, 'fake-bin');
  const realCurl = execFileSync('bash', ['-c', 'command -v curl'], { encoding: 'utf8' }).trim();
  writeExecutable(
    path.join(bin, 'curl'),
    `#!/usr/bin/env bash
args=()
for arg in "$@"; do
  arg="\${arg/#https:\\/\\/api.github.com/${serverUrl}/api}"
  arg="\${arg/#https:\\/\\/github.com/${serverUrl}/web}"
  args+=("$arg")
done
exec "${realCurl}" --noproxy '*' "\${args[@]}"
`,
  );
  // Skips backoff written with sleep; curl's own --retry backoff stays real.
  writeExecutable(path.join(bin, 'sleep'), '#!/bin/sh\nexit 0\n');

  const script = path.join(temp, 'step.sh');
  const outputFile = path.join(temp, 'github-output');
  fs.writeFileSync(script, evaluate(step.run));
  fs.writeFileSync(outputFile, '');

  const child = spawn('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', script], {
    cwd: ROOT,
    env: {
      ...process.env,
      PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      RUNNER_TEMP: temp,
      GITHUB_WORKSPACE: ROOT,
      GITHUB_ACTION_PATH: ACTION_DIR,
      GITHUB_OUTPUT: outputFile,
      GITHUB_PATH: path.join(temp, 'github-path'),
      ...Object.fromEntries(
        Object.entries(step.env ?? {}).map(([key, value]) => [key, evaluate(value)]),
      ),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (chunk) => (log += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));
  const code = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', resolve);
  });

  const outputs = Object.fromEntries(
    fs
      .readFileSync(outputFile, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
  );
  return { code, log, outputs };
}

async function resolveLatest(t, responses, flavor = 'deb') {
  const server = await startServer(t, {
    [API_PATH]: responses,
    [downloadPath('orca-server-sha256sums.txt')]: [`${SERVER_SHA}  ${SERVER}\n`],
  });
  const result = await runStep(RESOLVE, {
    temp: tempDir(t),
    serverUrl: server.url,
    context: { 'inputs.version': 'latest', 'inputs.flavor': flavor },
  });
  return { ...result, hits: server.hits[API_PATH] ?? 0 };
}

async function download(t, responses, { expectedSha = DEB_SHA, cached } = {}) {
  const temp = tempDir(t);
  const file = path.join(temp, 'orca-cache', DEB);
  if (cached) {
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, cached);
  }
  const server = await startServer(t, { [downloadPath(DEB)]: responses });
  const result = await runStep(DOWNLOAD, {
    temp,
    serverUrl: server.url,
    context: {
      'inputs.flavor': 'deb',
      'steps.resolve.outputs.asset-name': DEB,
      'steps.resolve.outputs.download-url': `https://github.com${downloadPath(DEB).slice('/web'.length)}`,
      'steps.resolve.outputs.expected-sha': expectedSha,
      'steps.resolve.outputs.version': VERSION,
    },
  });
  return { ...result, file, hits: server.hits[downloadPath(DEB)] ?? 0 };
}

function assertSucceeded({ code, log }) {
  assert.equal(code, 0, `step exited with ${code}:\n${log}`);
}

/** The step failed with an ::error:: annotation that mentions every one of `names`. */
function assertFailedNaming({ code, log }, ...names) {
  assert.notEqual(code, 0, `step must fail, but it succeeded:\n${log}`);
  const errors = log.split('\n').filter((line) => /^::error\b.*::/.test(line));
  assert.ok(
    errors.some((line) => names.every((name) => line.includes(name))),
    `step exited with ${code} without an ::error:: naming ${names.join(' and ')}:\n${log}`,
  );
}

// --- resolve ----------------------------------------------------------------

// The cause of #11. Linux rejects a single argument over 128 KiB, and macOS all
// arguments together over 1 MiB, so 2 MiB of release notes fails on both if the
// release JSON is ever passed on a command line (or in the environment).
for (const flavor of ['deb', 'server']) {
  test(`setup-orca: latest ${flavor} resolves when the release JSON exceeds the argument limit`, async (t) => {
    const result = await resolveLatest(t, [release({ body: 'x'.repeat(2 * 1024 * 1024) })], flavor);
    assertSucceeded(result);
    assert.equal(result.outputs.version, VERSION);
  });
}

test('setup-orca: latest deb takes its expected SHA-256 from the release asset digest', async (t) => {
  const result = await resolveLatest(t, [release()]);
  assertSucceeded(result);
  assert.equal(result.outputs['asset-name'], DEB);
  assert.equal(result.outputs['expected-sha'], DEB_SHA);
});

test('setup-orca: resolving latest retries a dropped connection', async (t) => {
  const result = await resolveLatest(t, [DROP, release()]);
  assertSucceeded(result);
  assert.equal(result.outputs.version, VERSION);
  assert.equal(result.hits, 2);
});

test('setup-orca: a latest release response that is not a release fails with a clear error', async (t) => {
  for (const body of [HTML, '{}']) {
    assertFailedNaming(await resolveLatest(t, [body]), 'stablyai/orca');
  }
});

test('setup-orca: a latest release without an uploaded deb fails naming the asset and release', async (t) => {
  const server = releaseAsset(SERVER, SERVER_SHA);
  const uploading = { ...releaseAsset(DEB, DEB_SHA), state: 'starter', digest: null };
  for (const assets of [[server], [server, uploading]]) {
    assertFailedNaming(await resolveLatest(t, [release({ assets })]), DEB, `v${VERSION}`);
  }
});

// The tag ends up in paths, URLs, $GITHUB_OUTPUT and the log, so anything but
// vX.Y.Z must be rejected first. Assets match the bad tag, so only a check of the
// tag itself can stop it.
const MALFORMED_TAGS = {
  // The second line would be read as the expected SHA-256.
  'with a newline': [`v${VERSION}\n${'a'.repeat(64)}`, `v${VERSION}\n`],
  'with a path traversal': [`v${VERSION}/../../../evil`, 'v../../evil'],
  'with a workflow command': ['v::error::injected', `v${VERSION}\n::warning::injected`],
  'that is not v-prefixed semver': [VERSION, 'v9.8', 'v09.8.7', 'v9.8.7.6', 'nightly', ''],
};
for (const flavor of ['deb', 'server']) {
  for (const [kind, tags] of Object.entries(MALFORMED_TAGS)) {
    test(`setup-orca: latest ${flavor} rejects a release tag ${kind}`, async (t) => {
      for (const tag of tags) {
        const deb = `orca-ide_${tag.replace(/^v/, '')}_amd64.deb`;
        const assets = [releaseAsset(deb, DEB_SHA), releaseAsset(SERVER, SERVER_SHA)];
        const result = await resolveLatest(t, [release({ tag_name: tag, assets })], flavor);
        const shown = `tag ${JSON.stringify(tag)}`;
        assert.notEqual(result.code, 0, `${shown} accepted: ${JSON.stringify(result.outputs)}`);
        assert.deepEqual(result.outputs, {}, `${shown}: rejected only after writing outputs`);
        assertFailedNaming(result, 'stablyai/orca', 'tag');
        // The runner executes any log line that starts with "::".
        assert.doesNotMatch(result.log, /^\s*::\w+::injected/m, `${shown}: command reached the log`);
      }
    });
  }

  test(`setup-orca: latest ${flavor} fails closed when the uploaded asset has no SHA-256 digest`, async (t) => {
    const name = flavor === 'deb' ? DEB : SERVER;
    for (const digest of [undefined, null, '', `sha512:${'a'.repeat(128)}`]) {
      const assets = [{ ...releaseAsset(name, DEB_SHA), digest }];
      const result = await resolveLatest(t, [release({ assets })], flavor);
      assertFailedNaming(result, name, `v${VERSION}`, 'digest');
      assert.deepEqual(result.outputs, {});
    }
  });

  test(`setup-orca: the pinned ${flavor} resolves from orca-version.json without a request`, async (t) => {
    const pin = JSON.parse(fs.readFileSync(path.join(ROOT, '.github/orca-version.json'), 'utf8'));
    const asset = flavor === 'deb' ? `orca-ide_${pin.version}_amd64.deb` : SERVER;
    for (const version of ['', pin.version, `v${pin.version}`]) {
      // No server is running, so any request fails the step.
      const result = await runStep(RESOLVE, {
        temp: tempDir(t),
        context: { 'inputs.version': version, 'inputs.flavor': flavor },
      });
      assertSucceeded(result);
      assert.deepEqual(result.outputs, {
        version: pin.version,
        'expected-sha': flavor === 'deb' ? pin.debSha256 : pin.serverSha256,
        'asset-name': asset,
        'download-url': `https://github.com/stablyai/orca/releases/download/v${pin.version}/${asset}`,
      });
    }
  });
}

// --- download ---------------------------------------------------------------

test('setup-orca: the download retries a dropped connection', async (t) => {
  const result = await download(t, [DROP, DEB_BYTES]);
  assertSucceeded(result);
  assert.equal(result.hits, 2);
  assert.deepEqual(fs.readFileSync(result.file), DEB_BYTES);
});

test('setup-orca: a cached package with the wrong SHA-256 is downloaded again', async (t) => {
  const result = await download(t, [DEB_BYTES], { cached: DEB_BYTES.subarray(0, 10) });
  assertSucceeded(result);
  assert.deepEqual(fs.readFileSync(result.file), DEB_BYTES);
});

// orca-version.json may hold uppercase hex: the CI contract and sha256sum -c allow it.
test('setup-orca: an uppercase expected SHA-256 matches a fresh download and a cached one', async (t) => {
  const expectedSha = DEB_SHA.toUpperCase();
  const fresh = await download(t, [DEB_BYTES], { expectedSha });
  assertSucceeded(fresh);
  assert.equal(fresh.hits, 1);

  const cached = await download(t, [DEB_BYTES], { expectedSha, cached: DEB_BYTES });
  assertSucceeded(cached);
  assert.equal(cached.hits, 0, 'a valid cached package must not be downloaded again');
});

test('setup-orca: a download that never matches its SHA-256 fails naming the asset', async (t) => {
  assertFailedNaming(await download(t, [HTML]), DEB);
});

test('setup-orca: without an expected SHA-256, a body that is not a package is rejected', async (t) => {
  for (const body of ['', HTML]) {
    assertFailedNaming(await download(t, [body], { expectedSha: '' }), DEB);
  }
});

// --- smoke check ------------------------------------------------------------

test('setup-orca: a CLI that cannot run fails with a clear error, not a bare 126', async (t) => {
  const temp = tempDir(t);
  // Executable bit set, but the ELF header is invalid, as for a wrong architecture.
  writeExecutable(
    path.join(temp, 'orca-server', `orca-server-${VERSION}-linux-x64`, 'bin', 'orca-ide'),
    Buffer.concat([Buffer.from('\x7fELF'), Buffer.alloc(60)]),
  );
  const result = await runStep(LOCATE, {
    temp,
    context: { 'inputs.flavor': 'server', 'steps.resolve.outputs.version': VERSION },
  });
  assertFailedNaming(result, 'orca-ide', VERSION);
});

// Contract for the repository's CI: workflows, setup action, scripts and lint config.
// These tests read files only; they never run a workflow or touch the network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKFLOWS = '.github/workflows';
const CI = `${WORKFLOWS}/ci.yml`;
const NIGHTLY = `${WORKFLOWS}/nightly.yml`;
const ORCA_VERSION = '.github/orca-version.json';
const SETUP_ORCA = '.github/actions/setup-orca/action.yml';

// https://semver.org/#is-there-a-suggested-regular-expression-regex-to-check-a-semver-string
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
const PINNED_ACTION = /^[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?@[0-9a-f]{40}$/i;

const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Normalises YAML's "scalar or list" fields (needs, branches) to a list. */
const asList = (value) => (value == null ? [] : [value].flat());

function assertExists(relPath) {
  assert.ok(fs.existsSync(path.join(ROOT, relPath)), `${relPath} missing`);
}

function readText(relPath) {
  assertExists(relPath);
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function readObject(relPath, parser) {
  const text = readText(relPath);
  let value;
  try {
    value = parser(text);
  } catch (error) {
    assert.fail(`${relPath} does not parse: ${error.message}`);
  }
  assert.ok(isObject(value), `${relPath} must contain a mapping at the top level`);
  return value;
}

const readYaml = (relPath) => readObject(relPath, (text) => parse(text));
const readJson = (relPath) => readObject(relPath, (text) => JSON.parse(text));

/** Every .yml/.yaml file below relDir (GitHub runs both extensions). */
function yamlFilesUnder(relDir) {
  assertExists(relDir);
  const files = fs
    .readdirSync(path.join(ROOT, relDir), { recursive: true })
    .map((entry) => `${relDir}/${entry.split(path.sep).join('/')}`)
    .filter((file) => /\.ya?ml$/.test(file))
    .sort();
  assert.ok(files.length > 0, `${relDir} contains no YAML files`);
  return files;
}

/** `on` may be a string, a list or a mapping; returns the event names. */
function eventNames(workflow, relPath) {
  const { on } = workflow;
  assert.ok(on != null, `${relPath}: key "on" missing`);
  return isObject(on) ? Object.keys(on) : asList(on);
}

function jobsOf(workflow, relPath) {
  assert.ok(isObject(workflow.jobs), `${relPath}: key "jobs" missing`);
  return workflow.jobs;
}

function assertHasJobs(jobs, names, relPath) {
  const missing = names.filter((name) => !isObject(jobs[name]));
  assert.deepEqual(missing, [], `${relPath}: jobs missing: ${missing.join(', ')}`);
}

/** Scopes a `permissions` value opens for writing; "write-all" counts as every scope. */
function writeScopes(permissions) {
  if (permissions === 'write-all') return ['write-all'];
  if (!isObject(permissions)) return [];
  return Object.keys(permissions).filter((scope) => permissions[scope] === 'write');
}

function assertReadOnlyByDefault(workflow, relPath) {
  assert.deepEqual(
    workflow.permissions,
    { contents: 'read' },
    `${relPath}: top-level permissions must be exactly { contents: read }`,
  );
}

/** All values stored under a `uses` key, at any depth. */
function collectUses(node) {
  if (Array.isArray(node)) return node.flatMap(collectUses);
  if (!isObject(node)) return [];
  return Object.entries(node).flatMap(([key, value]) =>
    key === 'uses' ? [value] : collectUses(value),
  );
}

/** The `run` scripts of a job's steps. */
const runScripts = (job) => asList(job?.steps).flatMap((step) => step?.run ?? []);

const HOST_E2E = /(?<![\w:-])test:e2e:host(?![\w:-])|e2e\/orca-host/;
const HOST_E2E_IS_LOCAL =
  'the real-host e2e is a local gate, because headless Orca on Linux has no plugin service; ' +
  'see "Real-host e2e" in docs/testing.md';

/** Node versions from any matrix axis or include entry whose name mentions "node". */
function matrixNodeVersions(matrix) {
  return [matrix, ...asList(matrix.include)]
    .filter(isObject)
    .flatMap((axes) => Object.entries(axes))
    .filter(([axis]) => /node/i.test(axis))
    .flatMap(([, versions]) => asList(versions))
    .map(String);
}

test('ci: ci.yml exists, parses, and runs on pull_request and push to main', () => {
  const workflow = readYaml(CI);
  const events = eventNames(workflow, CI);
  assert.ok(events.includes('pull_request'), `${CI}: "on" must include pull_request`);
  assert.ok(events.includes('push'), `${CI}: "on" must include push`);
  assert.ok(
    asList(workflow.on.push?.branches).includes('main'),
    `${CI}: on.push.branches must include main`,
  );
});

test('ci: ci.yml is read-only: top-level contents:read and no job-level write', () => {
  const workflow = readYaml(CI);
  assertReadOnlyByDefault(workflow, CI);
  const offenders = Object.entries(jobsOf(workflow, CI)).flatMap(([name, job]) =>
    writeScopes(job?.permissions).map((scope) => `${name} (${scope})`),
  );
  assert.deepEqual(offenders, [], `${CI}: jobs with write permission: ${offenders.join(', ')}`);
});

test('ci: ci.yml cancels superseded runs through top-level concurrency', () => {
  const { concurrency } = readYaml(CI);
  assert.ok(isObject(concurrency), `${CI}: top-level "concurrency" mapping missing`);
  assert.ok(concurrency.group, `${CI}: concurrency.group missing`);
  assert.equal(
    concurrency['cancel-in-progress'],
    true,
    `${CI}: concurrency.cancel-in-progress must be true`,
  );
});

test('ci: ci.yml defines lint, unit (Node 20 and 22) and orca-plugin', () => {
  const jobs = jobsOf(readYaml(CI), CI);
  assertHasJobs(jobs, ['lint', 'unit', 'orca-plugin'], CI);

  const matrix = jobs.unit.strategy?.matrix;
  assert.ok(isObject(matrix), `${CI}: unit.strategy.matrix missing`);
  const versions = matrixNodeVersions(matrix);
  for (const major of ['20', '22']) {
    assert.ok(
      versions.some((version) => version.split('.')[0] === major),
      `${CI}: unit matrix needs a Node ${major}.x entry, found [${versions.join(', ')}]`,
    );
  }
});

test('ci: ci.yml does not run the real-host e2e', () => {
  const jobs = jobsOf(readYaml(CI), CI);
  assert.ok(!('e2e-orca-host' in jobs), `${CI}: remove job e2e-orca-host: ${HOST_E2E_IS_LOCAL}`);
  const offenders = Object.keys(jobs).filter((name) =>
    runScripts(jobs[name]).some((script) => HOST_E2E.test(script)),
  );
  assert.deepEqual(
    offenders,
    [],
    `${CI}: jobs running test:e2e:host: ${offenders.join(', ')}: ${HOST_E2E_IS_LOCAL}`,
  );
});

test('ci: every job in ci.yml and nightly.yml has a positive timeout-minutes', () => {
  const offenders = [CI, NIGHTLY].flatMap((file) => {
    const jobs = Object.entries(jobsOf(readYaml(file), file));
    assert.ok(jobs.length > 0, `${file}: no jobs defined`);
    return jobs
      .filter(([, job]) => {
        const timeout = job?.['timeout-minutes'];
        return !(typeof timeout === 'number' && timeout > 0);
      })
      .map(([name]) => `${file}#${name}`);
  });
  assert.deepEqual(
    offenders,
    [],
    `jobs without a numeric timeout-minutes > 0: ${offenders.join(', ')}`,
  );
});

test('ci: no workflow is triggered by pull_request_target', () => {
  const offenders = yamlFilesUnder(WORKFLOWS).filter((file) =>
    eventNames(readYaml(file), file).includes('pull_request_target'),
  );
  assert.deepEqual(offenders, [], `pull_request_target used in: ${offenders.join(', ')}`);
});

test('ci: every "uses" is a local path or pinned to a 40-hex commit SHA', () => {
  const uses = yamlFilesUnder('.github').flatMap((file) =>
    collectUses(readYaml(file)).map((ref) => ({ file, ref: String(ref) })),
  );
  assert.ok(uses.length > 0, '.github: no "uses" found, so there is nothing to check');
  const offenders = uses
    .filter(({ ref }) => !ref.startsWith('./') && !PINNED_ACTION.test(ref))
    .map(({ file, ref }) => `${file}: ${ref}`);
  assert.deepEqual(offenders, [], `unpinned "uses":\n${offenders.join('\n')}`);
});

test('ci: orca-version.json pins a semver version and the .deb SHA-256', () => {
  const pin = readJson(ORCA_VERSION);
  assert.equal(typeof pin.version, 'string', `${ORCA_VERSION}: string "version" missing`);
  assert.match(pin.version, SEMVER, `${ORCA_VERSION}: "version" must be semver (no leading "v")`);
  assert.equal(typeof pin.debSha256, 'string', `${ORCA_VERSION}: string "debSha256" missing`);
  assert.match(
    pin.debSha256,
    /^[0-9a-f]{64}$/i,
    `${ORCA_VERSION}: "debSha256" must be 64 hex characters`,
  );
});

test('ci: setup-orca is a composite action that checks the pinned SHA-256', () => {
  const action = readYaml(SETUP_ORCA);
  assert.equal(action.runs?.using, 'composite', `${SETUP_ORCA}: runs.using must be "composite"`);
  // Searching the parsed document ignores YAML comments.
  assert.ok(
    JSON.stringify(action).includes('orca-version.json'),
    `${SETUP_ORCA}: must reference orca-version.json`,
  );
  // Reading the debSha256 key is not a check by itself, so that name does not count.
  assert.match(
    JSON.stringify(action.runs).replace(/deb[_-]?sha256/gi, ''),
    /sha256|shasum\s+(?:-a|--algorithm)\s*256/i,
    `${SETUP_ORCA}: runs must verify the download's SHA-256 (e.g. sha256sum -c)`,
  );
});

test('ci: nightly.yml is schedule/manual only, with issues:write limited to the canary', () => {
  const workflow = readYaml(NIGHTLY);
  const events = eventNames(workflow, NIGHTLY);
  for (const event of ['schedule', 'workflow_dispatch']) {
    assert.ok(events.includes(event), `${NIGHTLY}: "on" must include ${event}`);
  }
  for (const event of ['pull_request', 'pull_request_target']) {
    assert.ok(!events.includes(event), `${NIGHTLY}: "on" must not include ${event}`);
  }
  assertReadOnlyByDefault(workflow, NIGHTLY);

  const jobs = jobsOf(workflow, NIGHTLY);
  assertHasJobs(jobs, ['e2e-wsl-windows', 'orca-latest-canary'], NIGHTLY);
  // runs-on may be a string, a list of labels or a { group, labels } mapping.
  assert.match(
    JSON.stringify(jobs['e2e-wsl-windows']['runs-on'] ?? ''),
    /windows/i,
    `${NIGHTLY}: e2e-wsl-windows must run on a windows runner`,
  );

  const issueWriters = Object.keys(jobs).filter((name) =>
    writeScopes(jobs[name]?.permissions).some((scope) => ['issues', 'write-all'].includes(scope)),
  );
  assert.deepEqual(
    issueWriters,
    ['orca-latest-canary'],
    `${NIGHTLY}: only orca-latest-canary may have issues: write, found [${issueWriters.join(', ')}]`,
  );
  assert.equal(
    jobs['orca-latest-canary'].permissions.issues,
    'write',
    `${NIGHTLY}: orca-latest-canary must request issues: write explicitly, not write-all`,
  );
});

test('ci: the nightly canary runs test:orca but not the real-host e2e', () => {
  const jobs = jobsOf(readYaml(NIGHTLY), NIGHTLY);
  assertHasJobs(jobs, ['orca-latest-canary'], NIGHTLY);
  const scripts = runScripts(jobs['orca-latest-canary']);
  assert.ok(
    scripts.some((script) => /(?<![\w:-])test:orca(?![\w:-])/.test(script)),
    `${NIGHTLY}: orca-latest-canary must run test:orca`,
  );
  assert.ok(
    !scripts.some((script) => HOST_E2E.test(script)),
    `${NIGHTLY}: orca-latest-canary must not run test:e2e:host: ${HOST_E2E_IS_LOCAL}`,
  );
});

test('ci: root package.json exposes the CI scripts and test runs unit and orca', () => {
  const { scripts = {} } = readJson('package.json');
  const required = ['lint', 'test:unit', 'test:orca', 'test:e2e:host', 'check:dist', 'test:ci'];
  const missing = required.filter((name) => !scripts[name]);
  assert.deepEqual(missing, [], `package.json: scripts missing: ${missing.join(', ')}`);
  for (const name of ['test:unit', 'test:orca']) {
    // Whole-word match, so test:unit:watch does not count as test:unit.
    assert.match(
      scripts.test ?? '',
      new RegExp(`(?<![\\w:-])${name}(?![\\w:-])`),
      `package.json: scripts.test must run ${name}`,
    );
  }
});

test('ci: eslint.config.mjs exists at the repo root', () => {
  assertExists('eslint.config.mjs');
});

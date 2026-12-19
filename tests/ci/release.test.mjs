// Contract for the release automation: the version scripts and release.yml.
// These tests read files and write only to a temp directory; they never run a
// workflow, push, or touch the network.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { latestVersion, nextVersion } from '../../scripts/next-version.mjs';
import {
  MANIFESTS,
  RELEASE_FILES,
  setLockVersion,
  setManifestVersion,
  setVersion,
} from '../../scripts/set-version.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RELEASE = '.github/workflows/release.yml';
const NEXT_VERSION = path.join(ROOT, 'scripts/next-version.mjs');

const readText = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');
const readRelease = () => parse(readText(RELEASE));
const runScripts = (job) => (job?.steps ?? []).flatMap((step) => step?.run ?? []);

// --- next-version -----------------------------------------------------------

test('release: next version is the latest vX.Y.Z tag plus one patch', () => {
  assert.equal(nextVersion(['v0.1.3', 'v0.1.5', 'v0.1.4']), '0.1.6');
  assert.equal(nextVersion(['v0.1.9', 'v0.1.10']), '0.1.11', 'tags compare numerically, not as text');
  assert.equal(nextVersion(['v1.2.3']), '1.2.4');
});

test('release: tags that are not vX.Y.Z are ignored, and no tags gives 0.0.1', () => {
  const tags = ['v0.1.5', 'v9.9.9-rc.1', 'v9.9.9+build', 'release-9', '9.9.9', 'v09.1.1', 'latest'];
  assert.equal(latestVersion(tags), '0.1.5');
  assert.equal(nextVersion(tags), '0.1.6');
  assert.equal(latestVersion([]), null);
  assert.equal(nextVersion([]), '0.0.1');
});

test('release: a manual override replaces the patch bump', () => {
  const tags = ['v0.1.5'];
  assert.equal(nextVersion(tags, '0.2.0'), '0.2.0');
  assert.equal(nextVersion(tags, 'v1.0.0'), '1.0.0', 'a leading "v" is accepted');
  assert.equal(nextVersion(tags, ' 0.1.7 '), '0.1.7', 'surrounding spaces are trimmed');
  assert.equal(nextVersion(tags, ''), '0.1.6', 'an empty override means the patch bump');
  assert.equal(nextVersion(tags, '   '), '0.1.6');
  assert.equal(nextVersion([], '0.0.0'), '0.0.0', 'any valid version is allowed with no tags');
});

test('release: an override at or below the latest tag is rejected', () => {
  const tags = ['v0.1.5'];
  for (const lower of ['0.1.5', '0.1.4', '0.0.9', 'v0.1.5']) {
    assert.throws(() => nextVersion(tags, lower), /greater than the latest tag v0\.1\.5/, lower);
  }
});

test('release: an override that is not X.Y.Z is rejected', () => {
  for (const invalid of ['0.2', '0.2.0.1', '0.2.0-rc.1', '0.2.0+build', '01.2.0', 'x.y.z', 'vv0.2.0', '-1.0.0']) {
    assert.throws(() => nextVersion(['v0.1.5'], invalid), /must be X\.Y\.Z/, invalid);
  }
});

test('release: the CLI reads git tags and prints the version or fails', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'next-version-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'x');
    git('tag', 'v0.1.4');
    git('tag', 'v0.1.5');
    const run = (...args) =>
      execFileSync(process.execPath, [NEXT_VERSION, ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();
    assert.equal(run(), '0.1.6');
    assert.equal(run('--override', ''), '0.1.6');
    assert.equal(run('--override', '0.2.0'), '0.2.0');
    assert.throws(() => run('--override', '0.1.5'), (error) => error.status === 1);
    assert.throws(() => run('--override', 'nope'), (error) => error.status === 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// --- set-version ------------------------------------------------------------

test('release: set-version covers every file v0.1.4 bumped', () => {
  assert.deepEqual(
    [...RELEASE_FILES].sort(),
    [
      'hosts/orca/package.json',
      'hosts/vscode/package.json',
      'orca-plugin.json',
      'package-lock.json',
      'package.json',
      'packages/core/package.json',
      'packages/protocol/package.json',
      'packages/ui/package.json',
    ],
  );
});

test('release: set-version changes only the top-level version and keeps formatting', () => {
  const manifest = readText('orca-plugin.json');
  const updated = setManifestVersion(manifest, '9.8.7', 'orca-plugin.json');
  assert.equal(JSON.parse(updated).version, '9.8.7');
  const changed = manifest.split('\n').filter((line, i) => line !== updated.split('\n')[i]);
  assert.deepEqual(changed, [`  "version": "${JSON.parse(manifest).version}",`]);

  const nested = '{\n  "name": "x",\n  "deps": {\n    "version": "1.0.0"\n  },\n  "version": "0.1.0"\n}\n';
  assert.equal(JSON.parse(setManifestVersion(nested, '0.2.0')).deps.version, '1.0.0');
  assert.throws(() => setManifestVersion('{\n  "name": "x"\n}\n', '0.2.0'), /no top-level "version"/);
});

test('release: set-version updates the lockfile root and workspaces, not dependencies', () => {
  const before = JSON.parse(readText('package-lock.json'));
  const after = JSON.parse(setLockVersion(readText('package-lock.json'), '9.8.7'));
  assert.equal(after.version, '9.8.7');
  const changed = Object.keys(after.packages).filter(
    (key) => after.packages[key].version !== before.packages[key].version,
  );
  assert.deepEqual(changed.sort(), ['', 'hosts/orca', 'hosts/vscode', 'packages/core', 'packages/protocol', 'packages/ui']);
  assert.ok(changed.every((key) => after.packages[key].version === '9.8.7'));
});

test('release: set-version writes one version to every release file and rejects bad input', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'set-version-'));
  try {
    for (const file of RELEASE_FILES) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, file), path.join(dir, file));
    }
    setVersion(dir, '9.8.7');
    for (const file of MANIFESTS) {
      assert.equal(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')).version, '9.8.7', file);
    }
    for (const bad of ['v9.8.7', '9.8', '9.8.7-rc.1', '']) {
      assert.throws(() => setVersion(dir, bad), /must be X\.Y\.Z/, bad);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// --- release.yml ------------------------------------------------------------

test('release: release.yml runs after CI on main and on manual dispatch with a version input', () => {
  const workflow = readRelease();
  assert.deepEqual(Object.keys(workflow.on).sort(), ['workflow_dispatch', 'workflow_run']);
  assert.deepEqual(workflow.on.workflow_run.workflows, ['CI'], 'gate on the CI workflow');
  assert.equal(parse(readText('.github/workflows/ci.yml')).name, 'CI', 'ci.yml must be named CI');
  assert.deepEqual(workflow.on.workflow_run.types, ['completed']);
  assert.deepEqual(workflow.on.workflow_run.branches, ['main']);
  const input = workflow.on.workflow_dispatch.inputs?.version;
  assert.ok(input, 'workflow_dispatch needs a "version" input');
  assert.equal(input.required, false);
});

test('release: release.yml releases only after CI succeeded, never for a release commit', () => {
  const job = readRelease().jobs.release;
  assert.ok(job, 'job "release" missing');
  const condition = String(job.if);
  for (const required of [
    "github.event.workflow_run.conclusion == 'success'",
    "github.event.workflow_run.event == 'push'",
    "github.event.workflow_run.head_branch == 'main'",
    "!startsWith(github.event.workflow_run.head_commit.message, 'chore(release):')",
    "github.ref == 'refs/heads/main'",
  ]) {
    assert.ok(condition.includes(required), `release.if must include ${required}`);
  }
  const scripts = runScripts(job).join('\n');
  assert.match(scripts, /actions\/workflows\/ci\.yml\/runs\?head_sha=/, 'a manual run must check CI passed');
});

test('release: release.yml is serialized and write access is limited to the release job', () => {
  const workflow = readRelease();
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.equal(workflow.concurrency?.group, 'release');
  assert.equal(workflow.concurrency?.['cancel-in-progress'], false, 'never cancel a release halfway');
  assert.deepEqual(Object.keys(workflow.jobs), ['release']);
  assert.equal(workflow.jobs.release.permissions?.contents, 'write');
  const timeout = workflow.jobs.release['timeout-minutes'];
  assert.ok(typeof timeout === 'number' && timeout > 0, 'release needs timeout-minutes');
});

test('release: release.yml bumps, builds, tests, tags vX.Y.Z and pushes only the tag', () => {
  const scripts = runScripts(readRelease().jobs.release).join('\n');
  for (const [pattern, what] of [
    [/node scripts\/next-version\.mjs --override/, 'compute the version with next-version.mjs'],
    [/node scripts\/set-version\.mjs/, 'set the version with set-version.mjs'],
    [/npm ci/, 'npm ci'],
    [/npm run build\b/, 'rebuild dist'],
    [/npm run test:unit/, 'run unit tests'],
    [/npm run test:orca/, 'run the Orca plugin tests'],
    [/git add -A -- hosts\/orca\/dist/, 'commit the rebuilt dist'],
    [/git commit -m "chore\(release\): v\$\{VERSION\}/, 'commit chore(release): vX.Y.Z'],
    [/git tag -a "v\$\{VERSION\}"/, 'tag vX.Y.Z'],
    [/git push origin "refs\/tags\/v\$\{VERSION\}"/, 'push the tag'],
    [/gh release create "v\$\{VERSION\}".*--generate-notes/, 'create a release with generated notes'],
  ]) {
    assert.match(scripts, pattern, `release.yml must ${what}`);
  }
  // main may be protected: the workflow must never push a branch.
  const pushes = scripts.split('\n').filter((line) => /\bgit push\b/.test(line));
  assert.deepEqual(
    pushes.filter((line) => !/refs\/tags\//.test(line)),
    [],
    'release.yml may push only refs/tags/*, never main',
  );
});

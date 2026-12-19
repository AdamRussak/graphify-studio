// Sets the release version in every file a release bumps.
//
//   node scripts/set-version.mjs 0.1.6
//
// Rebuild hosts/orca/dist afterwards: mcp.mjs embeds the version.
// Used by .github/workflows/release.yml.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseVersion } from './next-version.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Manifests whose top-level "version" a release sets. */
export const MANIFESTS = [
  'package.json',
  'orca-plugin.json',
  'hosts/orca/package.json',
  'hosts/vscode/package.json',
  'packages/core/package.json',
  'packages/protocol/package.json',
  'packages/ui/package.json',
];

export const LOCKFILE = 'package-lock.json';

/** Lockfile entries for the root and each workspace (the manifests above, minus orca-plugin.json). */
const LOCK_ENTRIES = ['', 'hosts/orca', 'hosts/vscode', 'packages/core', 'packages/protocol', 'packages/ui'];

/** Every file a release changes besides hosts/orca/dist. */
export const RELEASE_FILES = [...MANIFESTS, LOCKFILE];

const TOP_LEVEL_VERSION = /^( {2}"version": )"[^"]*"/m;

/** Replaces the top-level "version" in place, keeping the file's own formatting. */
export function setManifestVersion(text, version, file = 'manifest') {
  if (!TOP_LEVEL_VERSION.test(text)) {
    throw new Error(`${file}: no top-level "version" field`);
  }
  const updated = text.replace(TOP_LEVEL_VERSION, `$1"${version}"`);
  if (JSON.parse(updated).version !== version) {
    throw new Error(`${file}: the first indented "version" is not the top-level one`);
  }
  return updated;
}

/** Sets the root and workspace versions in package-lock.json (npm's own 2-space format). */
export function setLockVersion(text, version, file = LOCKFILE) {
  const lock = JSON.parse(text);
  if (`${JSON.stringify(lock, null, 2)}\n` !== text) {
    throw new Error(`${file}: not in npm's 2-space JSON format; run npm install first`);
  }
  lock.version = version;
  for (const entry of LOCK_ENTRIES) {
    if (!lock.packages?.[entry]) throw new Error(`${file}: packages["${entry}"] missing`);
    lock.packages[entry].version = version;
  }
  return `${JSON.stringify(lock, null, 2)}\n`;
}

export function setVersion(root, version) {
  if (!parseVersion(version) || version.startsWith('v')) {
    throw new Error(`version "${version}" must be X.Y.Z without a leading "v"`);
  }
  const edit = (file, change) => {
    const full = path.join(root, file);
    fs.writeFileSync(full, change(fs.readFileSync(full, 'utf8'), version, file));
  };
  for (const file of MANIFESTS) edit(file, setManifestVersion);
  edit(LOCKFILE, setLockVersion);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const version = process.argv[2] ?? '';
    setVersion(ROOT, version);
    process.stdout.write(`set version ${version} in ${RELEASE_FILES.join(', ')}\n`);
  } catch (error) {
    process.stderr.write(`set-version: ${error.message}\n`);
    process.exit(1);
  }
}

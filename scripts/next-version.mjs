// Computes the next release version from the repository's vX.Y.Z tags.
//
//   node scripts/next-version.mjs                 → latest tag + 1 patch (v0.1.5 → 0.1.6)
//   node scripts/next-version.mjs --override 0.2.0 → 0.2.0, if it is X.Y.Z and above the latest tag
//
// Prints the version without the leading "v". Used by .github/workflows/release.yml.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RELEASE = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const TAG = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** Parses "X.Y.Z" or "vX.Y.Z" (no pre-release or build part) into numbers, or null. */
export function parseVersion(value, pattern = RELEASE) {
  const match = pattern.exec(String(value).trim());
  return match ? match.slice(1, 4).map(Number) : null;
}

export function compareVersions(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

const format = (parts) => parts.join('.');

/** The highest vX.Y.Z tag in `tags`, as "X.Y.Z", or null. Other tags are ignored. */
export function latestVersion(tags) {
  const versions = tags.map((tag) => parseVersion(tag, TAG)).filter(Boolean);
  if (versions.length === 0) return null;
  return format(versions.sort(compareVersions).at(-1));
}

/**
 * The version to release: the override when given, else the latest tag plus one patch.
 * With no tags, the automatic version is 0.0.1. Throws on an override that is not
 * X.Y.Z or not greater than the latest tag.
 */
export function nextVersion(tags, override = '') {
  const latest = latestVersion(tags);
  const current = latest ? parseVersion(latest) : [0, 0, 0];
  const wanted = String(override ?? '').trim();
  if (wanted === '') {
    return format([current[0], current[1], current[2] + 1]);
  }
  const parsed = parseVersion(wanted);
  if (!parsed) {
    throw new Error(`version override "${wanted}" must be X.Y.Z (e.g. 0.2.0), without pre-release or build parts`);
  }
  if (latest && compareVersions(parsed, current) <= 0) {
    throw new Error(`version override ${format(parsed)} must be greater than the latest tag v${latest}`);
  }
  return format(parsed);
}

function main(argv) {
  const index = argv.indexOf('--override');
  const override = index === -1 ? '' : (argv[index + 1] ?? '');
  const tags = execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' })
    .split('\n')
    .map((tag) => tag.trim())
    .filter(Boolean);
  process.stdout.write(`${nextVersion(tags, override)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`next-version: ${error.message}\n`);
    process.exit(1);
  }
}

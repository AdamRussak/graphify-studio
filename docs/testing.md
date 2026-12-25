# Testing

How Graphify Studio is tested, what each layer can and cannot prove, and how to run it on macOS or Linux.

## Run everything locally

You need Node.js 22 and the `orca` CLI on your `PATH`. The last command, the [real-host e2e](#real-host-e2e), also needs macOS with the desktop Orca app and a running Docker with Compose. Skip it on Linux, where it cannot pass. On Linux, also check that `orca --version` prints an Orca version: GNOME's screen reader is also called `orca`.

Run these from the repository root, in this order:

```bash
orca plugin types .
npm ci
npm run build
npm run lint -- --max-warnings 0
npm run typecheck
npm run test:ci
npm run test:unit
orca plugin validate . --json
orca plugin check . --json
npm run test:orca
npm run check:dist
npm run test:e2e:host
```

`npm test` is a shortcut for `test:unit` followed by `test:orca`.

> **Run one Orca suite or e2e run at a time per machine**, across all worktrees. The worker, the MCP server and their tests share one file, `graphify-studio-nav.json` in the OS temp directory, so parallel runs can read each other's navigation signals. E2e runs also build and use the same image tag, `graphify-studio-e2e-remote-runtime:<version>`.

## Layers

| Layer | Command | Runs in | Needs first |
|---|---|---|---|
| Lint | `npm run lint -- --max-warnings 0` | `ci.yml` → `lint` | protocol and core built |
| Typecheck | `npm run typecheck` | `ci.yml` → `lint` | `orca plugin types .`, protocol and core built |
| CI contract | `npm run test:ci` | `ci.yml` → `lint` | `npm ci` |
| Unit | `npm run test:unit` | `ci.yml` → `unit` (Node 20 and 22) | protocol and core built |
| Committed bundles | `npm run check:dist` | `ci.yml` → `orca-plugin` | `npm ci` |
| Orca plugin | `npm run test:orca` | `ci.yml` → `orca-plugin` | `orca` CLI, current `hosts/orca/dist` |
| Real-host e2e | `npm run test:e2e:host` | Local only, not in CI | macOS, desktop Orca with its `orca` CLI, Docker, current `hosts/orca/dist` |
| Nightly | — | `nightly.yml` | GitHub Actions |

### Lint

ESLint with type-aware rules for the packages and the VS Code host. Warnings fail the check because of `--max-warnings 0`. To build only what lint needs:

```bash
npm run build:protocol && npm run build:core
```

CI also runs `actionlint` on the workflows.

### Typecheck

`hosts/orca/tsconfig.json` extends `.orca/types/tsconfig.json`. That directory is gitignored, so generate it in every new clone or worktree:

```bash
orca plugin types .
```

Do this before `npm ci` or `npm install`, as CI does, because a symlink in `node_modules/.bin` can make the command fail with `plugin_invalid`. If you see that error, remove `node_modules`, generate the types, then run `npm ci` again.

### Unit

Vitest suites for `packages/core`, `packages/ui` and `hosts/vscode`. The VS Code tests import the built `@graphify-studio/core`, and core needs the protocol declarations, so build protocol first and then core (see [Lint](#lint)). To run one suite:

```bash
npm --workspace=@graphify-studio/core run test
npm --workspace=@graphify-studio/ui run test
npm --workspace=./hosts/vscode run test
```

The two S11 tests in core are reported as skipped unless `GRAPHIFY_E2E_WSL_DISTRO` is set. That is expected on macOS and Linux.

### Orca plugin tests

`npm run test:orca` runs `orca plugin test hosts/orca --json`. The tests mount the real worker against a mock Orca host. They import the bundles in `hosts/orca/dist`, not the TypeScript source, so **rebuild after every source change** or you test the old code:

```bash
npm run build
npm run test:orca
```

### Committed bundles (`check:dist`)

Orca installs the bundles committed in `hosts/orca/dist`. `npm run check:dist` rebuilds everything and fails if a tracked file there differs from the git index. It ignores untracked files, and it passes if the rebuilt files are staged but not committed. The `orca-plugin` job in CI also rejects staged or untracked files under `hosts/orca/dist`. When the check fails, stage the rebuilt `hosts/orca/dist` and commit it with your change. The source maps embed the source, so even a comment change in `packages/core/src` can change them.

### CI contract tests

`tests/ci/ci-contract.test.mjs` checks the workflows themselves: required jobs and scripts, read-only permissions, timeouts, actions pinned to a commit SHA, and the Orca pin. It also checks that neither `ci.yml` nor the nightly canary runs the real-host e2e.

### Real-host e2e

**This suite is a local gate. It does not run in CI**, so a green pull request says nothing about it. Run it on macOS, with the desktop Orca app and Docker running, before you merge a change to the `hosts/orca` worker or to the harness in `e2e/orca-host`:

```bash
npm run build
npm run test:e2e:host
```

GitHub's runners cannot run it:

- **Linux:** headless `orca serve` has no plugin service. With Orca 1.4.312, both the server tarball and the `.deb` start, but `orca plugin dev load` fails with `Plugin service is not available on this runtime`.
- **macOS:** the runners have no Docker, which S7 and the `known-limitation` test need.

Every pull request still has to pass the mock scenarios: S1–S10 and S12, with S7m standing in for S7.

**Follow-up:** revisit this when Orca ships a headless plugin service on Linux. Watch the Orca release notes and the nightly canary. The canary only shows that the plugin tests pass on the latest Orca, so to confirm the service exists, try `orca plugin dev load` against a headless `orca serve` on Linux.

`e2e/orca-host` runs the built plugin in a real Orca:

1. It starts a headless `orca serve` on `127.0.0.1` with a temporary profile, so it does not use your own Orca profile.
2. It builds and starts a Docker container with a second Orca runtime. The container's repository, `/home/dev/repo`, must not exist on your machine.
3. It pairs the two, adds two local repositories and the remote one, loads the plugin and sends it requests.

The local host is whatever `orca` is on your `PATH`. The container always uses the version in `.github/orca-version.json`. The image is `linux/amd64`, so Docker emulates it on Apple Silicon.

The harness removes its containers when it finishes or is interrupted. To look for leftovers after a crash:

```bash
docker ps -a --filter label=graphify-e2e=1
```

### Nightly

`nightly.yml` runs on a schedule and can be started by hand. It has two jobs:

- **`e2e-wsl-windows`** installs a WSL1 Ubuntu distro on `windows-latest` and runs S11 against it. The job fails if the S11 tests are skipped.
- **`orca-latest-canary`** runs the Orca plugin tests with the latest Orca release. It does not run the [real-host e2e](#real-host-e2e). If the job fails on `main`, it comments on the open issue titled `ci-canary: Orca latest failing` that `github-actions[bot]` created, and opens a new one if there is none. An issue with that title from anyone else is ignored.

## Scenario matrix

The scenarios come from [issue #3](https://github.com/AdamRussak/graphify-studio/issues/3): workspaces in WSL, SSH and other remote runtimes. The ID is the prefix of the test name. Mock scenarios run on every pull request. The real-host column is the [local gate](#real-host-e2e).

| ID | What it covers | Mock | Real host (local) | Nightly |
|---|---|:---:|:---:|:---:|
| **S1** | A local workspace with a graph loads, and sync runs graphify. A listed WSL workspace with a readable path also loads. | ✓ | ✓ (load only) | |
| **S2** | A local workspace without a graph says to run `graphify extract`. | ✓ | ✓ | |
| **S3** | On Windows, the project's `hostId` names the WSL distro, and the graph loads from `\\wsl.localhost`. | ✓ | | via S11 |
| **S4** | On Windows with an unknown distro, the graph loads only if exactly one distro has it (or, before a first scan, exactly one has the folder). Two matches keep the runtime message. | ✓ | | via S11 (one match) |
| **S5** | A focused WSL workspace missing from `workspace.list` loads when its folder can be found, also next to listed local workspaces. Otherwise it gets the remote-runtime message, not "No workspace is open". Includes the `\\wsl$\` fallback and a failing `project.list`. | ✓ | | |
| **S6** | An SSH workspace is reported as out of reach. It never uses the WSL fallback and never runs graphify. | ✓ | | |
| **S7** | A workspace in a paired remote runtime is reported as not open, never as a local graph. | | ✓ | |
| **S7m** | The mock side of S7: a request for an unlisted workspace never gets another workspace's graph, sync, editor or agent. Also covers the error wording, the `none` sentinel, ID and path mapping, and focus changes. | ✓ | | |
| **S8** | The `graph.json` editor waits for a document that arrives late, and never falls back to a workspace lookup. | ✓ (UI) | | |
| **S9** | A WSL share that hangs gives the runtime message within a time limit and is not read again while cached. | ✓ | | |
| **S10** | Sync never runs the Windows-side graphify against a path derived from a workspace ID. | ✓ | | |
| **S11** | The default WSL lookup finds a real distro, with and without a `hostId`. | | | ✓ |
| **S12** | In a WSL workspace, a scan (including the first) runs graphify through `wsl.exe`, and chat and agent launch go through Orca's CLI. Uses fake `wsl.exe` and `orca.exe` programs. | ✓ | | |

Where the tests are:

- **Mock:** `hosts/orca/src/worker.test.ts`, with setups in `hosts/orca/src/test-support/scenarios.ts`.
- **S8:** `packages/ui/tests/editor-document.test.tsx`. `packages/ui/tests/app-startup.test.tsx` covers how the panel handles an unlisted focused workspace, without a scenario ID.
- **Real host:** `e2e/orca-host/run.test.mjs`.
- **S11:** `packages/core/tests/wsl-real.test.ts`. It tests the path lookup in core, not the whole plugin inside Orca on Windows.

## Known limitations

- **CI never loads the plugin into a real Orca host.** The [real-host e2e](#real-host-e2e) runs only on a developer's Mac, so someone has to remember to run it.
- **A headless worker cannot see paired runtimes.** Its project and workspace lists hold only local entries, and it has no focused workspace, so it cannot tell that an ID is remote. Real-host S7 therefore expects `Workspace <id> is not open in this Orca window.` Only the mock tests cover the "remote runtime (WSL or SSH)" wording.
- **Real WSL runs only in the nightly Windows job**, and only on WSL1. Pull requests rely on mocks for it.
- **SSH has no real-host test.** S6 is mock only.
- **Orca uses two forms of workspace ID.** The plugin's `workspace.list` returns `identity:…` IDs, while `orca worktree list` reports `<repoId>::<path>`. The worker maps the second form to a listed workspace by project and path. If nothing matches, it refuses the request.

### If the `known-limitation` e2e test fails

`known-limitation: workspaces.list does not include the paired runtime workspace` records today's Orca behavior. Read the failed assertion first:

- **"Orca may now list workspaces from paired runtimes"** means Orca probably gained the feature. This is not a plugin regression. Check how the remote workspace is listed, revisit issue #3, then update this test, the S7 expectation and this page.
- **"workspaces.list must include the local workspace"** means the listing itself is broken. Treat it as a real failure.

## Bumping Orca

CI and the e2e container use the version pinned in `.github/orca-version.json`. Update all three fields together:

| Field | Value |
|---|---|
| `version` | The release version, without the leading `v`. |
| `debSha256` | SHA-256 of `orca-ide_<version>_amd64.deb`, as 64 hex characters. |
| `serverSha256` | SHA-256 of `orca-server-linux-x64.tar.gz`, as 64 hex characters. |

The release's `orca-server-sha256sums.txt` lists only the server tarballs. Take the `.deb` hash from the digest GitHub records for the release asset. GitHub writes it as `sha256:<hash>`, but the pin must hold only the hash, so the second command strips the `sha256:` prefix:

```bash
VERSION=1.4.312
curl -fsSL "https://github.com/stablyai/orca/releases/download/v${VERSION}/orca-server-sha256sums.txt"
gh api "repos/stablyai/orca/releases/tags/v${VERSION}" \
  --jq '.assets[] | select(.name | endswith("_amd64.deb")) | .digest | ltrimstr("sha256:")'
```

For 1.4.312 the second command prints the stored `debSha256` value:

```text
4447e45146e18a6ff3ac30e7176e50d45110623ccc9de370208929946fbb1e77
```

Then run `npm run test:ci`, `npm run test:orca` and, on macOS, `npm run test:e2e:host`. The first and last read the pin. The local Orca under test is still the one on your `PATH`, so update it too.

These fail closed, so a wrong pin stops the run instead of installing an unverified file:

- `setup-orca` stops if a pinned hash is missing or does not match the download.
- `setup-orca` refuses an explicit `.deb` version other than the pinned one, because no checksum file covers it.
- `setup-orca` takes the latest `.deb` and server hashes from the GitHub release asset `digest` and stops if that digest is missing or does not match the download.
- The e2e harness rejects a malformed `version` or `serverSha256`.
- The container build stops unless the tarball matches both `serverSha256` and the release's checksum file.
- The CI contract tests reject a malformed `version` or `debSha256`.

The nightly canary uses the same check: it installs the latest `.deb` only after matching the SHA-256 from that release asset digest.

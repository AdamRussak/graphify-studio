// Frozen contract for ./harness.mjs. The tests in run.test.mjs rely on nothing else.

export interface HostHandle { bin: string; dataDir: string; port: number; env: Record<string, string> }
export interface RemoteHandle { containerId: string; port: number; pairingCode: string; repoPath: string }

/** Starts a headless `orca serve` on loopback with a fresh private profile (ORCA_USER_DATA_PATH = dataDir), never the user's own Orca, and resolves once it is ready; `env` is what every CLI call against this host must run with. */
export function startHost(opts?: { port?: number }): Promise<HostHandle>;

/** Starts a Docker container running `orca serve` with a committed git fixture repo at the absolute `repoPath`, which does NOT exist on the runner; `withGraph` controls whether `<repoPath>/graphify-out/graph.json` exists; resolves once `pairingCode` can be used from the runner. */
export function startRemoteRuntime(opts: { withGraph: boolean }): Promise<RemoteHandle>;

/** Saves the remote in the host profile under `name` (`orca environment add`) and resolves with the saved environment's id and name. */
export function pairRemote(host: HostHandle, remote: RemoteHandle, name: string): Promise<{ environmentId: string; name: string }>;

/** Adds the repo at absolute `path` (`orca repo add`; `kind` defaults to 'git'), on the paired server when `environment` (id or name) is set, and resolves with its repo id and the id of its main workspace as Orca reports it (`<repoId>::<path>` for git), once that workspace is listed by the server that owns it. */
export function addRepo(host: HostHandle, opts: { path: string; environment?: string; kind?: 'git' | 'folder' }): Promise<{ repoId: string; workspaceId: string }>;

/** Loads the plugin folder `dir` as a development plugin (`orca plugin dev load`), approving it with the fingerprint from the `approval_required` error, and resolves with its plugin key. */
export function loadPlugin(host: HostHandle, dir: string): Promise<{ pluginKey: string }>;

/** Calls a worker handler (`orca plugin dev request`) and resolves with the handler's own return value, without the CLI envelope; rejects when the handler or the CLI fails; `timeoutMs` defaults to 30000 (Orca's maximum is 120000). */
export function request<T = unknown>(host: HostHandle, pluginKey: string, handler: string, data?: unknown, opts?: { timeoutMs?: number }): Promise<T>;

/** Stops each host process and removes its dataDir, and force-removes each container; attempts every handle even if one fails, and is safe with no handles or already stopped ones. */
export function teardown(...handles: Array<HostHandle | RemoteHandle>): Promise<void>;

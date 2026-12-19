import os from 'node:os';
import path from 'node:path';
import type { ChatSendResult, ChatTarget } from '@graphify-studio/protocol';
import { execFileText, findExecutable, pathDirs } from './exec.js';

/**
 * Orca's own CLI, for workspaces the plugin host API can't reach yet (WSL runtimes,
 * stablyai/orca#30852). The CLI can address them with `--environment`.
 */

const ORCA_CLI_TIMEOUT_MS = 20_000;
const ENVIRONMENT_TTL_MS = 30_000;
const WSL_HOST_PREFIX = 'runtime:wsl%3A';

/** Prefix of chat target ids that go through Orca's CLI. */
export const ORCA_CLI_TARGET = 'orca-cli:';

/** Absolute path of `orca.exe` on Windows, or null. Never the `orca.cmd` wrapper (that needs a shell). */
export function resolveOrcaCli(): string | null {
  if (process.platform !== 'win32') return null;
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return findExecutable('orca.exe', [...pathDirs(), path.join(localAppData, 'Programs', 'orca', 'resources', 'bin')]);
}

/** Runs `orca <args> --json` and returns its `result`. Throws with the CLI's error message. */
export async function orcaCliJson<T>(args: string[], timeoutMs = ORCA_CLI_TIMEOUT_MS): Promise<T> {
  const cli = resolveOrcaCli();
  if (!cli) throw new Error('Orca CLI (orca.exe) not found');
  const res = await execFileText(cli, [...args, '--json'], { timeoutMs });
  let parsed: { ok?: boolean; result?: T; error?: { message?: string } } | null = null;
  try {
    parsed = JSON.parse(res.stdout);
  } catch {
    parsed = null;
  }
  if (parsed?.ok) return parsed.result as T;
  throw new Error(parsed?.error?.message || res.stderr.trim() || res.error?.message || `orca ${args[0]} failed`);
}

const environments = new Map<string, { at: number; name: string }>();

/**
 * `--environment` value for a WSL distro: the name of host `wsl:<distro>` in
 * `orca host list --include-wsl`. A found name is reused for 30 seconds.
 */
export async function orcaWslEnvironment(distro: string): Promise<string | null> {
  const id = `wsl:${distro.toLowerCase()}`;
  const cached = environments.get(id);
  if (cached && Date.now() - cached.at < ENVIRONMENT_TTL_MS) return cached.name;
  const result = await orcaCliJson<{ hosts?: Array<{ kind?: string; id?: string; name?: string }> }>([
    'host',
    'list',
    '--include-wsl'
  ]);
  const name = result.hosts?.find((host) => host.kind === 'environment' && host.id?.toLowerCase() === id)?.name ?? null;
  if (name) environments.set(id, { at: Date.now(), name });
  else environments.delete(id);
  return name;
}

/**
 * Distro of a WSL workspace the plugin host API can't reach, read from its Orca host id
 * (`runtime:wsl%3A<distro>`). Null for any other workspace, and off Windows.
 */
export function wslDistroOf(
  workspace: { hostId?: string | null; idDerived?: boolean } | null | undefined,
  platform: NodeJS.Platform = process.platform
): string | null {
  if (!workspace?.idDerived || platform !== 'win32') return null;
  if (!workspace.hostId?.startsWith(WSL_HOST_PREFIX)) return null;
  try {
    return decodeURIComponent(workspace.hostId.slice(WSL_HOST_PREFIX.length)) || null;
  } catch {
    return null;
  }
}

/** Row of `orca agent list`. */
export interface CliAgent {
  orcaSessionId?: string;
  /** `chat` or `terminal`. */
  kind?: string;
  agent?: string | null;
  state?: string;
  title?: string | null;
  /** `<tabId>:<leafId>` of the pane a terminal agent runs in. */
  paneKey?: string;
}

/** Row of `orca terminal list`. */
export interface CliTerminal {
  handle?: string;
  title?: string | null;
  writable?: boolean;
  tabId?: string;
  leafId?: string;
}

/**
 * Chat targets of a WSL workspace, agents first. `orca agent send` refuses terminal agents, so
 * those are addressed through the terminal they run in, and left out when it is not writable.
 */
export function cliChatTargets(agents: CliAgent[], terminals: CliTerminal[]): ChatTarget[] {
  const writable = terminals.filter((terminal) => terminal.handle && terminal.writable !== false);
  const handleByPane = new Map<string, string>();
  for (const terminal of writable) {
    if (terminal.handle && terminal.tabId && terminal.leafId) {
      handleByPane.set(`${terminal.tabId}:${terminal.leafId}`, terminal.handle);
    }
  }

  const targets: ChatTarget[] = [];
  const agentHandles = new Set<string>();
  for (const agent of [...agents].sort((a, b) => Number(a.state === 'done') - Number(b.state === 'done'))) {
    const handle = agent.kind !== 'chat' && agent.paneKey ? handleByPane.get(agent.paneKey) : undefined;
    let ref: string;
    if (handle) {
      if (agentHandles.has(handle)) continue;
      agentHandles.add(handle);
      ref = `terminal:${handle}`;
    } else if (agent.kind !== 'terminal' && agent.orcaSessionId) {
      ref = `agent:${agent.orcaSessionId}`;
    } else {
      continue;
    }
    targets.push({
      id: `${ORCA_CLI_TARGET}${ref}`,
      label: `${agent.agent || 'agent'} (${agent.title || agent.state || 'open'})`,
      kind: 'agent',
      agent: agent.agent ?? null,
      state: agent.state
    });
  }
  for (const { handle, title } of writable) {
    if (!handle || agentHandles.has(handle)) continue;
    targets.push({ id: `${ORCA_CLI_TARGET}terminal:${handle}`, label: title || handle, kind: 'terminal' });
  }
  return targets;
}

export interface OrcaCliScope {
  /** `--environment <name>` for the WSL runtime. */
  environment: string[];
  /** `--worktree id:<workspace id>`. */
  worktree: string[];
}

/**
 * Sends through Orca's CLI. Chat agents can only take a submitted message, not a draft.
 * Free text goes as `--text=<text>`, so text that starts with `-` is never read as a flag.
 */
export async function sendCliChat(
  scope: OrcaCliScope,
  target: ChatTarget,
  text: string,
  enter: boolean
): Promise<ChatSendResult> {
  const ref = target.id.slice(ORCA_CLI_TARGET.length);
  const fail = (error: string): ChatSendResult => ({ ok: false, delivery: 'terminal', targetLabel: target.label, error });
  try {
    if (ref.startsWith('agent:')) {
      if (!enter) return fail('This agent runs in WSL and only takes sent messages. Use Send Now or Copy Context.');
      await orcaCliJson(['agent', 'send', `--id=${ref.slice('agent:'.length)}`, `--text=${text}`, ...scope.environment]);
    } else {
      const args = ['terminal', 'send', '--terminal', ref.slice('terminal:'.length), `--text=${text}`];
      await orcaCliJson([...args, ...(enter ? ['--enter'] : []), ...scope.environment]);
    }
    return { ok: true, delivery: 'terminal', targetLabel: target.label };
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatTarget } from '@graphify-studio/protocol';

const exec = vi.hoisted(() => ({
  execFileText: vi.fn(),
  findExecutable: vi.fn((name: string) => `C:\\bin\\${name}`),
  resolveWslExe: vi.fn(() => 'C:\\Windows\\System32\\wsl.exe')
}));

vi.mock('../src/exec.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/exec.js')>()),
  ...exec
}));

const { cliChatTargets, orcaCliJson, sendCliChat, wslDistroOf } = await import('../src/orca-cli.js');
const { decodeOutput } = await import('../src/exec.js');
const { runGraphifyInWsl } = await import('../src/runner.js');

const realPlatform = process.platform;
const setPlatform = (value: NodeJS.Platform) => Object.defineProperty(process, 'platform', { value });
const reply = (stdout: string, stderr = '', error: Error | null = null) => ({ stdout, stderr, error });
const lastArgs = () => exec.execFileText.mock.calls.at(-1)?.[1] as string[];

beforeEach(() => {
  setPlatform('win32');
  exec.execFileText.mockReset();
});

afterEach(() => {
  setPlatform(realPlatform);
});

describe('wslDistroOf', () => {
  it('reads and decodes the distro from a runtime:wsl%3A host id', () => {
    expect(wslDistroOf({ idDerived: true, hostId: 'runtime:wsl%3AUbuntu-24.04' }, 'win32')).toBe('Ubuntu-24.04');
    expect(wslDistroOf({ idDerived: true, hostId: 'runtime:wsl%3AMy%20Distro' }, 'win32')).toBe('My Distro');
  });

  it('returns null for other hosts, listed workspaces, bad encoding and off Windows', () => {
    expect(wslDistroOf({ idDerived: true, hostId: 'ssh:box' }, 'win32')).toBeNull();
    expect(wslDistroOf({ idDerived: true, hostId: null }, 'win32')).toBeNull();
    expect(wslDistroOf({ idDerived: false, hostId: 'runtime:wsl%3AUbuntu' }, 'win32')).toBeNull();
    expect(wslDistroOf({ idDerived: true, hostId: 'runtime:wsl%3A%E0' }, 'win32')).toBeNull();
    expect(wslDistroOf({ idDerived: true, hostId: 'runtime:wsl%3AUbuntu' }, 'linux')).toBeNull();
    expect(wslDistroOf(null, 'win32')).toBeNull();
  });
});

describe('orcaCliJson', () => {
  it('returns result when the CLI reports ok, and adds --json', async () => {
    exec.execFileText.mockResolvedValue(reply(JSON.stringify({ ok: true, result: { hosts: [] } })));
    expect(await orcaCliJson(['host', 'list'])).toEqual({ hosts: [] });
    expect(lastArgs()).toEqual(['host', 'list', '--json']);
  });

  it("throws the CLI's error message", async () => {
    exec.execFileText.mockResolvedValue(reply(JSON.stringify({ ok: false, error: { message: 'agent_unknown' } })));
    await expect(orcaCliJson(['agent', 'send'])).rejects.toThrow('agent_unknown');
  });

  it('throws stderr when the output is not JSON', async () => {
    exec.execFileText.mockResolvedValue(reply('not json', 'boom\n', new Error('exit 1')));
    await expect(orcaCliJson(['agent', 'list'])).rejects.toThrow('boom');
  });
});

describe('cliChatTargets', () => {
  const pane = { tabId: 'tab', leafId: 'leaf' };

  it('addresses a terminal agent through its terminal, and lists that terminal once', () => {
    const targets = cliChatTargets(
      [
        { kind: 'terminal', orcaSessionId: 's1', agent: 'codex', state: 'waiting', paneKey: 'tab:leaf' },
        { kind: 'chat', orcaSessionId: 's2', agent: 'claude', state: 'done', paneKey: 'chat:1' }
      ],
      [
        { handle: 'term_1', title: 'codex', writable: true, ...pane },
        { handle: 'term_2', title: 'zsh', writable: true, tabId: 'tab', leafId: 'other' }
      ]
    );
    expect(targets.map(({ id, kind }) => [id, kind])).toEqual([
      ['orca-cli:terminal:term_1', 'agent'],
      ['orca-cli:agent:s2', 'agent'],
      ['orca-cli:terminal:term_2', 'terminal']
    ]);
  });

  it('leaves out a terminal agent whose terminal is missing or not writable', () => {
    const agent = { kind: 'terminal', orcaSessionId: 's1', paneKey: 'tab:leaf' };
    expect(cliChatTargets([agent], [])).toEqual([]);
    expect(cliChatTargets([agent], [{ handle: 'term_1', writable: false, ...pane }])).toEqual([]);
  });
});

describe('decodeOutput', () => {
  it('reads wsl.exe output as UTF-16LE and as UTF-8 (WSL_UTF8=1)', () => {
    expect(decodeOutput(Buffer.from('Debian\r\n', 'utf16le'))).toBe('Debian\r\n');
    expect(decodeOutput(Buffer.from('Debian\r\n', 'utf8'))).toBe('Debian\r\n');
  });
});

describe('sendCliChat', () => {
  const scope = { environment: ['--environment', 'wsl-ubuntu'], worktree: ['--worktree', 'id:w1'] };
  const agent: ChatTarget = { id: 'orca-cli:agent:orca_session_id:abc', label: 'claude', kind: 'agent' };
  const terminal: ChatTarget = { id: 'orca-cli:terminal:term_1', label: 'zsh', kind: 'terminal' };
  const ok = () => exec.execFileText.mockResolvedValue(reply(JSON.stringify({ ok: true, result: {} })));

  it('sends to an agent, with text that starts with - kept as the --text value', async () => {
    ok();
    expect((await sendCliChat(scope, agent, '--worktree x', true)).ok).toBe(true);
    expect(lastArgs()).toEqual([
      'agent',
      'send',
      '--id=orca_session_id:abc',
      '--text=--worktree x',
      '--environment',
      'wsl-ubuntu',
      '--json'
    ]);
  });

  it('sends to a terminal, with --enter only when asked', async () => {
    ok();
    await sendCliChat(scope, terminal, '-x', false);
    expect(lastArgs()).toEqual(['terminal', 'send', '--terminal', 'term_1', '--text=-x', '--environment', 'wsl-ubuntu', '--json']);
    await sendCliChat(scope, terminal, 'ls', true);
    expect(lastArgs()).toContain('--enter');
  });

  it('refuses a draft to an agent without calling the CLI', async () => {
    const result = await sendCliChat(scope, agent, 'hi', false);
    expect(result.ok).toBe(false);
    expect(exec.execFileText).not.toHaveBeenCalled();
  });

  it('reports a CLI failure', async () => {
    exec.execFileText.mockResolvedValue(reply(JSON.stringify({ ok: false, error: { message: 'terminal_handle_stale' } })));
    expect(await sendCliChat(scope, terminal, 'ls', true)).toMatchObject({ ok: false, error: 'terminal_handle_stale' });
  });
});

describe('runGraphifyInWsl', () => {
  const refused = 'Cannot run graphify in this WSL workspace.';

  it.each([
    ['a bad distro name', 'Ubuntu; rm -rf /', '/home/me/repo'],
    ['a relative path', 'Ubuntu', 'home/me/repo'],
    ['a path with ..', 'Ubuntu', '/home/me/../../etc']
  ])('rejects %s without running wsl.exe', async (_case, distro, linuxPath) => {
    const result = await runGraphifyInWsl(distro, linuxPath, '/nonexistent/graph.json');
    expect(result).toMatchObject({ ok: false, error: refused });
    expect(exec.execFileText).not.toHaveBeenCalled();
  });

  it('runs graphify through wsl.exe in the distro and folder', async () => {
    exec.execFileText.mockResolvedValue(reply('done'));
    const result = await runGraphifyInWsl('Ubuntu-24.04', '/home/me/repo', '/nonexistent/graph.json');
    expect(result.ok).toBe(true);
    expect(lastArgs().slice(0, 6)).toEqual(['-d', 'Ubuntu-24.04', '--cd', '/home/me/repo', '--', 'bash']);
  });
});

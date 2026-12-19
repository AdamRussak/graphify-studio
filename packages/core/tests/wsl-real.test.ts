// S11 (issue #3): the default WSL probe against a real distro on a Windows host.
//
// Skipped unless GRAPHIFY_E2E_WSL_DISTRO names an installed distro that has
// <repo path>/graphify-out/graph.json. The repo path is /home/runner/repo, or
// GRAPHIFY_E2E_WSL_REPO_PATH. For the hostId-less case only that distro may have the file.
// Start the distro first: the resolver gives up after 2 seconds.
import { describe, expect, it } from 'vitest';

const distro = process.env.GRAPHIFY_E2E_WSL_DISTRO;
const repoPath = process.env.GRAPHIFY_E2E_WSL_REPO_PATH || '/home/runner/repo';
const workspaceId = `test-repo::${repoPath}`;
const GRAPH_PATH = 'graphify-out/graph.json';
const WSL_SHARE = /^\\\\(?:wsl\.localhost|wsl\$)\\/i;

describe.skipIf(!process.env.GRAPHIFY_E2E_WSL_DISTRO)('S11: real WSL distro', () => {
  it('resolves the workspace through the distro named by the hostId', async () => {
    const { resolveWorkspaceIdFsPath } = await import('../src/remote-workspace.js');
    const resolved = await resolveWorkspaceIdFsPath(workspaceId, `runtime:wsl%3A${distro}`, GRAPH_PATH);
    expect(resolved).not.toBeNull();
    expect(resolved?.distro).toBe(distro);
    expect(resolved?.fsPath).toMatch(WSL_SHARE);
  });

  it('finds the distro by itself when there is no hostId', async () => {
    const { resolveWorkspaceIdFsPath } = await import('../src/remote-workspace.js');
    const resolved = await resolveWorkspaceIdFsPath(workspaceId, null, GRAPH_PATH);
    expect(resolved).not.toBeNull();
    expect(resolved?.distro).toBe(distro);
    expect(resolved?.fsPath).toMatch(WSL_SHARE);
  });
});

import type { WorkspaceInfo } from '@graphify-studio/protocol';

/** Always follow the host-prioritized (focused/active) workspace at index 0. */
export function selectInitialWorkspaceId(workspaces: WorkspaceInfo[]): string | undefined {
  return workspaces[0]?.id;
}

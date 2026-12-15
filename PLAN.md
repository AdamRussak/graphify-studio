# Graphify Studio — Implementation Plan

## Phase 1: Monorepo Scaffold, `packages/protocol`, & `packages/core`
- **Goal:** Establish the npm workspaces monorepo, shared typed RPC & `HostBridge` contract, and `GraphIndex` engine parsing real `graphify-out/` artifacts (`graph.json`, `.graphify_analysis.json`, `manifest.json`) with sub-450 KB pagination, fallback analysis, import-cycle detection, and cursor-to-symbol lookup.
- **Acceptance:** Unit tests pass against a fixture from `<repo>/graphify-out/` and a 5,000-node synthetic stress test.

## Phase 2: Shared Dual-Renderer UI (`packages/ui`)
- **Goal:** Build the offline-safe React UI implementing the 4 lenses (Sigma.js WebGL Community Map, React Flow + ELKjs Call-Flow/Blast-Radius DAG, Risk Radar, and Node Inspector Drawer), theme bridge (`--orca-*` / `--vscode-*`), and host bridges (`orcaBridge`, `vscodeBridge`, `devBridge`).
- **Acceptance:** Vite production bundle builds with zero external URLs, zero `eval`, relative `./` paths, and passing Vitest tests.

## Phase 3: Native Orca Plugin (`hosts/orca`)
- **Goal:** Implement `orca-plugin.json` (`manifestVersion: 2`, `trusted-worker`), Node worker with `fs.watch`, status bar freshness badge, sidebar panel, and isolated custom editor on `graph.json`.
- **Acceptance:** `orca plugin validate`, `orca plugin test`, and `orca plugin check` all exit `0` with zero errors; `orca plugin inspect` output captured.

## Phase 4: Native VS Code Extension (`hosts/vscode`) & Repo Integration
- **Goal:** Implement VS Code extension host with `WebviewPanel`, Activity Bar Sidebar, Custom Editor, Status Bar, exact line jump, cursor-synced ego-graph, CodeLens, and `.vsix` packaging; document `plugins/` in root `README.md` and `plugins/graphify-studio/README.md`.
- **Acceptance:** Typecheck, build, all Vitest tests, Orca CLI checks, and `vsce package` succeed.

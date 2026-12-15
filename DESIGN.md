# Graphify Studio — Design Specification

## Overview

Graphify Studio is a dual-target, offline-safe interactive visualizer for `graphify` (`graphify-out/graph.json` and `.graphify_analysis.json`), shipping from a single codebase to:
- **Orca** (`hosts/orca/`): `trusted-worker` plugin with a Sidebar Panel, an isolated Custom Editor on `graph.json`, Status Bar freshness badge, workspace switcher, and `fs.watch` live reload.
- **VS Code** (`hosts/vscode/`): Extension with a full-tab `WebviewPanel`, Activity Bar Sidebar View, Custom Editor on `graphify-out/graph.json`, Status Bar badge, cursor-synced ego-graph, exact line jump, and optional symbol CodeLens.

## Architecture

```
packages/protocol  (Typed RPC DTOs, events, HostBridge interface)
       ▲
       ├─────────────────┬─────────────────┐
packages/core      packages/ui        hosts/orca & hosts/vscode
(GraphIndex,       (Sigma.js WebGL    (Host adapters, file watchers,
 cycle detector,    + React Flow/ELK,  editor navigation, export save)
 pagination)        4 visual lenses)
```

### Host-Side Indexing & Paginated RPC

Orca enforces a **1 MiB** limit on `plugin.request` responses (`256 KiB` on `panels.post`). Because `graphify-out/graph.json` easily exceeds 1 MiB on medium/large repositories, raw `graph.json` is never sent over RPC. Instead, `packages/core` runs inside the Node host (Orca worker / VS Code extension host) and serves compact, query-driven endpoints:

1. `workspaces.list` — available workspaces and whether `graphify-out/graph.json` exists.
2. `graph.summary` — freshness (`built_at_commit` vs `HEAD`), stats, community rollups, god-nodes, import cycles, and inferred surprises (< 80 KB).
3. `graph.macroPage` — paginated compact nodes (`{ id, l, c, t, d, x, y, f?, s?, ext? }`) and edges (`{ s, t, r, inf?, w? }`) strictly capped under 450 KB per page. When `nodes > 5000` and no community filter is active, switches to `mode: "supergraph"` (community super-nodes + cross-community edges).
4. `graph.subgraph` — focused 10–150 node subgraphs (`community`, `ego`, `blast`, `path`) for React Flow + ELKjs.
5. `graph.nodeDetail` — single node record with grouped incoming/outgoing edges by relation.
6. `graph.search` — ranked fuzzy search across labels, file paths, and communities.
7. `graph.reload` — invalidates cache and reloads from disk.
8. `editor.open` — path-traversal-guarded open-in-editor (`sourceFile` + optional `line`).

### Four Graphic Lenses (`packages/ui`)

1. **Community Map (Sigma.js WebGL)**: Semantic macro constellation clustered by community island, colored by community, sized by degree, with `INFERRED` vs `EXTRACTED` filtering, hover neighborhood highlighting, and PNG export.
2. **Call-Flow & Blast-Radius DAG (React Flow + ELKjs)**: Left-to-right hierarchical DAG supporting **Ego Graph** (`Callers <- Target -> Callees & Tests`), **Blast Radius** (reverse impact), **Community Drill-Down**, and **Shortest Path**, with depth 1–3, relation filters, and vector SVG / PNG export.
3. **Architecture & Risk Radar**: KPI header + interactive panels for God Nodes, Import Cycles, Community Cohesion, and Inferred Surprises.
4. **Node Inspector Drawer**: Full metadata, grouped incoming/outgoing relations, editor jump, and lens pivot actions.

### Security & Sandbox Constraints

- **Zero external network calls** in UI HTML/CSS/JS; all assets bundled locally with relative `./` paths.
- **Zero `eval`** in UI/worker bundles so Orca `plugin check` and strict Webview CSP pass cleanly.
- **Path traversal guard** in both hosts: `sourceFile` is resolved against the active workspace root and rejected if outside `workspaceRoot + path.sep`.

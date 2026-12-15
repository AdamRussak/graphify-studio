# Graphify Studio

Dual-target, offline-safe interactive visualizer for [graphify](https://github.com/Graphify-Labs/graphify) code knowledge graphs (`graphify-out/graph.json` and `.graphify_analysis.json`). Built once in shared TypeScript packages and packaged for both **Orca** and **VS Code**.

## Four Visual Lenses

1. **Community Map (Sigma.js WebGL)** — Macro constellation grouped by community island, colored by community, sized by degree, with `INFERRED` vs `EXTRACTED` edge filters, Language & Folder facets, and PNG export. Automatically switches to a community super-graph above 5,000 nodes.
2. **Call-Flow & Blast-Radius DAG (React Flow + ELKjs)** — Left-to-right hierarchical diagrams for **Ego Graph** (`Callers <- Target -> Callees & Tests`), **Blast Radius** (reverse impact), **Community Drill-Down**, and **Shortest Path**, with 1–3 hop depth controls, relation filters, Pin toggles, and SVG export.
3. **Architecture & Risk Radar** — Visual KPI summary and interactive cards for **God Nodes**, **Import Cycles**, **Community Cohesion**, and **Inferred Surprises**, each with one-click **Ask / Send** chat actions.
4. **Node Inspector Drawer** — Full symbol metadata (`source_file:source_location`), grouped incoming/outgoing relations, editor jump, Pin toggle, **Ask / Send** menu, and lens pivot actions.
5. **Graphify Sync & Language/Folder Filters** — Filter any lens by language or top-level folder, or run incremental **Update** (`graphify update .`) and **Full Scan** (`graphify extract . --code-only`) directly from the toolbar.

## Chat ↔ Graphify Studio Bridge

1. **Context Packets & Prompt Templates** — Generates compact (~300–600 token) Markdown context packets with exact `file:line` references, caller/callee neighborhoods, or import-cycle loops using templates (`Explain`, `Refactor`, `Break Cycle`, `Write Tests`, `Trace Flow`).
2. **Pin Basket** — Pin multiple symbols across the Inspector, DAG cards, and Community Map; Graphify Studio collects them in a floating Pin Basket and traces connecting shortest paths between pinned nodes before sending to chat.
3. **Chat Transfer Actions** — Available in the Inspector, DAG toolbar, Radar cards, and Pin Basket:
   - **Copy Context** — Copies the compact Markdown packet to your clipboard.
   - **Draft in Chat** (`enter: false`) — Inserts the context packet into your active Orca agent terminal or VS Code Chat without submitting, so you can edit your question first.
   - **Send Now** (`enter: true`) — Sends the context packet directly to the selected agent/terminal target.
   - **Ask New Agent** — Launches a dedicated agent (`claude`, `cursor`, `antigravity`, `codex` in Orca via `agent.launch`, or an agent terminal / VS Code Chat in VS Code) pre-seeded with the packet.
4. **Two-Way Loop (`Chat → Graphify Studio`)** — The Orca plugin contributes a bundled stdio MCP server (`graphify-studio` → `dist/mcp.mjs`) exposing four tools:
   - `graphify_focus_node` — Focus a symbol by id or label in the Community Map or DAG (`ego` / `blast`) and return its `file:line` metadata.
   - `graphify_show_path` — Trace the shortest path between two symbols in the DAG and return the Markdown packet.
   - `graphify_show_community` — Filter the Community Map to a community, language, or folder and return its brief.
   - `graphify_get_context` — Build a compact Markdown context packet (`node`, `subgraph`, `community`, `cycle`, `surprise`, `pinned`) without leaving chat.

## Architecture

```text
graphify-studio/
├── orca-plugin.json # Root Orca plugin manifest (manifestVersion 2, trusted-worker)
├── LICENSE
├── packages/
│   ├── protocol/   # Typed RPC DTOs, events, and HostBridge interface
│   ├── core/       # GraphIndex, loader, cycle detector, sub-450 KB pagination
│   └── ui/         # React + Sigma.js + React Flow + ELKjs (zero CDN, zero eval)
└── hosts/
    ├── orca/       # Native Orca trusted-worker plugin (worker, stdio MCP server, built dist/)
    └── vscode/     # Native VS Code extension (panel, sidebar, editor, CodeLens, cursor sync, chat bridge)
```

## Build & Test

```bash
npm install
npm run build
npm run typecheck
npm test
```

## Run Standalone Browser Preview

```bash
npm --workspace=@graphify-studio/ui run dev
```

## Use in Orca

Inspect capabilities, contributed MCP server (`graphify-studio`), and commands (`graphify.open`, `graphify.refresh`, `graphify.focus`) first. Requested capabilities: `workspace:read`, `workspace:write`, `storage:own`, `settings:own`, `agent:read`, `terminal:send`, `agent:launch`.

### Install from GitHub

1. Install from GitHub (the first run stops with `approval_required`, lists the requested permissions, and prints the exact `--approve <fingerprint>` command to re-run):

   ```bash
   orca plugin install AdamRussak/graphify-studio
   # then re-run with the printed approval fingerprint:
   orca plugin install AdamRussak/graphify-studio --approve <fingerprint>
   ```

2. Verify (`isDev: false`) and open:

   ```bash
   orca plugin list
   orca plugin open adamrussak.graphify-studio --panel graphify-sidebar
   orca plugin open adamrussak.graphify-studio --editor /path/to/repo/graphify-out/graph.json
   ```

3. Update or uninstall:

   ```bash
   orca plugin update adamrussak.graphify-studio
   orca plugin uninstall adamrussak.graphify-studio
   ```

### Development mode (live reload)

Dev mode automatically skips `node_modules/` and `.orca/` (whereas `orca plugin install <dir>` and `orca plugin inspect <dir>` hash every file on disk, so use GitHub install or a clean export without `node_modules/` for non-dev installs).

```bash
orca plugin validate . --json
orca plugin check . --json
orca plugin test hosts/orca --json
```

When ready to load for development (pass the exact approval fingerprint printed by `orca plugin dev load` after reviewing the requested access):

```bash
orca plugin dev load .
# or watch for live reloads:
orca plugin dev watch .
# open panel or custom editor on graph.json:
orca plugin open local.graphify-studio --panel graphify-sidebar
orca plugin open local.graphify-studio --editor /path/to/repo/graphify-out/graph.json
```

## Use in VS Code

Requires VS Code `>= 1.85.0`.

### Build & install via CLI

One-liner (builds, packages `.vsix`, and installs/reinstalls with `--force`):

```bash
npm run install:vscode
```

Or run the two steps manually:

```bash
npm run package:vscode
code --install-extension hosts/vscode/graphify-studio-0.1.0.vsix --force
```

### Install via VS Code UI

1. Open **Extensions** (`Cmd+Shift+X`).
2. Open the **`...`** menu in the top-right corner and select **Install from VSIX...**.
3. Select `hosts/vscode/graphify-studio-0.1.0.vsix`.

### Uninstall

```bash
code --uninstall-extension local.graphify-studio
```

### Open in VS Code

In VS Code, run **Graphify Studio: Open Full Graph** (or **Refresh Graph** / **Show Blast Radius for Symbol**) from the Command Palette, open the **Graphify Studio** Activity Bar view, or right-click `graphify-out/graph.json` → **Open With... → Graphify Studio**.

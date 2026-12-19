# Graphify Studio

[![CI](https://github.com/AdamRussak/graphify-studio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/AdamRussak/graphify-studio/actions/workflows/ci.yml?query=branch%3Amain)

Turn your Graphify code graph into AI-ready context: pick a symbol, path or cycle and copy the prompt, draft it into an agent's chat, or start a new agent with it. Also includes a WebGL community map, call-flow/blast-radius DAG and risk radar.

![Pick a symbol and send its callers, callees and file:line references to an Orca agent as a ready-made prompt.](assets/cover.png)

## Install in Orca

**[Open in Orca](orca://plugins/adamrussak.graphify-studio?catalog=community)** — opens the plugin page in Orca, ready to install. If your browser doesn't follow the link, paste this into its address bar:

```text
orca://plugins/adamrussak.graphify-studio?catalog=community
```

If the link doesn't open Orca, add the community marketplace by hand:

1. In Orca, open **Settings → Plugins → Add marketplace**.
2. Enter `https://github.com/stablyai/orca-community-plugins.git` with ref `main`.
3. Find **Graphify Studio** in the list and click **Install**.

Or install from the command line. The first run lists the permissions the plugin asks for and prints an approval fingerprint; run it again with that fingerprint to confirm:

```bash
orca plugin install AdamRussak/graphify-studio
orca plugin install AdamRussak/graphify-studio --approve <fingerprint>
```

To update or remove it later:

```bash
orca plugin update adamrussak.graphify-studio
orca plugin uninstall adamrussak.graphify-studio
```

### Prerequisites

Graphify Studio shows the graph that the [graphify](https://github.com/Graphify-Labs/graphify) CLI builds for your code. Install graphify, then create the graph from your repository root:

```bash
graphify extract . --code-only
```

This writes `graphify-out/graph.json`, which Graphify Studio opens automatically. After that, use **Update** or **Full Scan** in the Graphify Studio toolbar to refresh it.

## Ask your agent about your code (AI Chat Bridge)

Select any symbol, path, community or import cycle and hand it to an AI agent as a ready-made prompt. Each prompt carries the exact `file:line` references, callers and callees, so the agent starts with the right context instead of searching for it.

The **Ask / Send** menu appears in four places:

- the **Inspector** (for the selected symbol)
- the **DAG toolbar** (for the call-flow, blast-radius or path you're looking at)
- each **Radar card** (god nodes, import cycles, community cohesion, surprises)
- the **Pin Basket** (for everything you've pinned)

![Choose a prompt template, then copy the context, draft it into an agent's chat, send it now, or start a new agent with it.](assets/01-chat-bridge.png)

### Four ways to send

| Action | What it does | Use it when |
|---|---|---|
| **Copy Context** | Copies the prompt to your clipboard. | You want to paste it somewhere else: another tool, a ticket or a doc. |
| **Draft in Chat** | Types the prompt into the chosen agent's chat without sending it. | You want to add your own question or edit the prompt first. |
| **Send Now** | Sends the prompt to the chosen agent straight away. | The template already says what you want. |
| **Ask New Agent** | Starts a new agent with the prompt already in its chat. | You want a fresh conversation focused on this one piece of code. |

### Prompt templates

Pick a template to put an instruction above the context. Choose **None** to send the context alone.

| Template | Prompt text |
|---|---|
| **Explain** | Explain how this code works, its responsibilities, and key dependencies based on the graph context below. |
| **Refactor** | Propose a clean refactor that reduces coupling without breaking the callers and tests listed below. |
| **Break Cycle** | Break this circular dependency cleanly (e.g. extract shared types/interface or invert dependency) without changing runtime behavior. |
| **Write Tests** | Write focused unit tests covering the target behavior, edge cases, and callers shown below. |
| **Trace Flow** | Trace the data and control flow across these symbols and identify any missing validation or brittle coupling. |

### Example

This is a real prompt, built from Graphify Studio's own graph with the **Explain** template on the `buildContextPacket()` symbol (about 600 tokens):

```markdown
Explain how this code works, its responsibilities, and key dependencies based on the graph context below.

## Graphify Context: `buildContextPacket()`
- **Target:** `packages/core/src/context-packet.ts:L59` (C3: hosts/orca, deg 20)
- **Scope:** graphify-studio
- **Incoming (10, showing up to 15):**
  - `getContext()` (`hosts/orca/src/mcp.ts:L248`) — calls (EXTRACTED)
  - `showCommunity()` (`hosts/orca/src/mcp.ts:L227`) — calls (EXTRACTED)
  - `showPath()` (`hosts/orca/src/mcp.ts:L208`) — calls (EXTRACTED)
  - `activate()` (`hosts/orca/src/worker.ts:L123`) — calls (EXTRACTED)
  - `buildContext()` (`hosts/vscode/src/rpcHandler.ts:L209`) — calls (EXTRACTED)
  - `mcp.ts` (`hosts/orca/src/mcp.ts:L1`) — imports (EXTRACTED)
  - `worker.ts` (`hosts/orca/src/worker.ts:L1`) — imports (EXTRACTED)
  - `rpcHandler.ts` (`hosts/vscode/src/rpcHandler.ts:L1`) — imports (EXTRACTED)
  - `context-packet.test.ts` (`packages/core/tests/context-packet.test.ts:L1`) — imports (EXTRACTED)
  - `context-packet.ts` (`packages/core/src/context-packet.ts:L1`) — contains (EXTRACTED)
- **Outgoing (10, showing up to 15):**
  - `collectFiles()` (`packages/core/src/context-packet.ts:L28`) — calls (EXTRACTED)
  - `withTemplatePrefix()` (`packages/core/src/context-packet.ts:L46`) — calls (EXTRACTED)
  - `buildFilterLine()` (`packages/core/src/context-packet.ts:L52`) — calls (EXTRACTED)
  - `flattenLinks()` (`packages/core/src/context-packet.ts:L36`) — calls (EXTRACTED)
  - `fmtLocation()` (`packages/core/src/context-packet.ts:L18`) — calls (EXTRACTED)
  - `fmtNodeLine()` (`packages/core/src/context-packet.ts:L23`) — calls (EXTRACTED)
  - `.getSubgraph()` (`packages/core/src/index-engine.ts:L1114`) — calls (INFERRED)
  - `.search()` (`packages/core/src/index-engine.ts:L1355`) — calls (INFERRED)
  - `.getSummary()` (`packages/core/src/index-engine.ts:L903`) — calls (INFERRED)
  - `.getNodeDetail()` (`packages/core/src/index-engine.ts:L1310`) — calls (INFERRED)
```

`EXTRACTED` links come straight from the source code. `INFERRED` links are graphify's best guess, so the agent knows which ones to double-check.

![The context packet lands in the agent's chat with the prompt and exact file:line references, ready to edit or send.](assets/02-packet-in-chat.png)

Here's the whole flow, from **Ask / Send** to the agent's reply:

![Pick a symbol, choose Ask / Send, then Send Now, and the agent answers using the graph context.](assets/chat-bridge-demo.gif)

### Pin Basket

Pin symbols from the Inspector, the DAG or the Community Map, and they collect in a floating Pin Basket. When you send the basket, Graphify Studio adds the shortest paths that connect the pinned symbols, so the agent sees how they relate as well as what they are.

### Supported agents

**Ask New Agent** can start **Claude**, **Cursor**, **Antigravity** or **Codex**. **Draft in Chat** and **Send Now** work with any agent that's already open in an Orca terminal; pick it from the **Chat target** list.

## Let your agent drive the graph (MCP)

The chat bridge works in the other direction too. Graphify Studio includes an MCP server that your agents can use to read the graph and move the view while you talk to them. It registers itself when you install the plugin; there's nothing to configure.

| Tool | What it does | Try asking your agent |
|---|---|---|
| `graphify_focus_node` | Finds a symbol by name, centers the Community Map or DAG on it, and returns its `file:line`. | "Focus `buildContextPacket` in Graphify Studio and show me its blast radius." |
| `graphify_show_path` | Finds the shortest path between two symbols and shows it in the DAG. | "Show the path from `activate` to `getNodeDetail` in the graph." |
| `graphify_show_community` | Filters the Community Map to one community, language or folder and summarizes it. | "Show me the `packages/core` folder in Graphify Studio and summarize what lives there." |
| `graphify_get_context` | Builds the same kind of prompt as the Chat Bridge for a symbol, neighborhood, community, cycle or set of symbols, without leaving the chat. | "Use graphify to get the context for `syncGraph` with the Write Tests template, then write the tests." |

## Explore the graph

Five views help you find the code worth asking about.

![Explore code communities in a WebGL map, filtered by language, folder and edge type.](assets/03-community-map.png)

1. **Community Map** — A WebGL map of your whole codebase, grouped and colored by community and sized by how connected each symbol is. Filter by language, folder, or by extracted vs. inferred links, and export a PNG. Very large graphs (over 5,000 symbols) switch to a community overview automatically.

![Trace callers, callees and blast radius in a call-flow graph you can export as SVG.](assets/04-call-flow-dag.png)

2. **Call-Flow & Blast-Radius DAG** — Left-to-right diagrams of what calls a symbol and what it calls (with its tests), what breaks if it changes, a single community, or the shortest path between two symbols. Choose 1–3 hops, filter by relation, pin symbols and export an SVG.

![Spot god nodes, import cycles and surprises, and ask an agent about any of them in one click.](assets/05-risk-radar.png)

3. **Architecture & Risk Radar** — Cards for **God Nodes**, **Import Cycles**, **Community Cohesion** and **Inferred Surprises**, each with its own **Ask / Send** menu.
4. **Inspector** — Everything about the selected symbol: its file and line, incoming and outgoing links grouped by type, a button to open it in the editor, Pin, **Ask / Send**, and shortcuts into the other views.
5. **Sync and filters** — Filter any view by language or top-level folder, and refresh the graph from the toolbar with **Update** (`graphify update .`) or **Full Scan** (`graphify extract . --code-only`).

## Commands, settings and status bar

| Type | Name | What it does |
|---|---|---|
| Command | **Graphify Studio: Open Panel** | Opens the Graphify Studio side panel. |
| Command | **Graphify Studio: Refresh Graph** | Reloads `graph.json` for the current workspace. |
| Command | **Graphify Studio: Focus Symbol** | Jumps to a symbol in the graph. |
| Setting | **Graph JSON Path** (`graphPath`) | Where to find `graph.json` in each workspace. Default: `graphify-out/graph.json`. |
| Setting | **Default Lens** (`defaultLens`) | The view that opens first: `map`, `flow` or `radar`. Default: `map`. |
| Status bar | **Graphify** | Shows the graph status for the current workspace; click it to open Graphify Studio. |
| Editor | **Graphify Studio** for `graph.json` | Open any `graph.json` with **Open With… → Graphify Studio** to see it full-size. |

## Permissions

| Permission | Why Graphify Studio needs it |
|---|---|
| `workspace:read` | Read `graph.json` and show the source files it points to. |
| `workspace:write` | Run **Update** / **Full Scan** to refresh the graph, and open files in the editor at the right line. |
| `storage:own` | Remember your pins and view state for each workspace. |
| `settings:own` | Store the **Graph JSON Path** and **Default Lens** settings. |
| `agent:read` | List the agents open in your terminals, for the **Chat target** picker. |
| `terminal:send` | **Draft in Chat** and **Send Now** only: type the prompt into the agent you chose. |
| `agent:launch` | **Ask New Agent** only: start a new agent with the prompt. |

`terminal:send` and `agent:launch` are used only by the Chat Bridge, and only when you click one of its buttons.

## VS Code

Graphify Studio also runs as a VS Code extension (VS Code `>= 1.85.0`), built from the same code. Ask / Send there drafts into an agent terminal or VS Code Chat.

Build and install it in one step (this builds, packages the `.vsix` and installs it, replacing any older copy):

```bash
npm run install:vscode
```

Or do the two steps yourself:

```bash
npm run package:vscode
code --install-extension hosts/vscode/graphify-studio-<version>.vsix --force
```

`<version>` is the version in `hosts/vscode/package.json`. To install from the VS Code UI instead, open **Extensions** (`Cmd+Shift+X`), choose **… → Install from VSIX…**, and pick the `graphify-studio-<version>.vsix` file in `hosts/vscode/`.

Then run **Graphify Studio: Open Full Graph**, **Refresh Graph** or **Show Blast Radius for Symbol** from the Command Palette, open the **Graphify Studio** view in the Activity Bar, or right-click `graphify-out/graph.json` and choose **Open With… → Graphify Studio**.

To uninstall:

```bash
code --uninstall-extension local.graphify-studio
```

## Development

### Build

```bash
orca plugin types .   # only needed for typecheck; run it before npm install
npm install
npm run build
```

### Testing

After a build, these commands cover the main checks. They are a subset of what CI runs. You need the `orca` CLI:

```bash
npm run typecheck
npm run lint -- --max-warnings 0
npm test
npm run check:dist
```

The end-to-end tests against a real Orca host are a local gate and do not run in CI: headless Orca on Linux fails with `Plugin service is not available on this runtime`, and GitHub's macOS runners have no Docker. Run them on macOS, with the desktop Orca app and Docker, before merging changes to the `hosts/orca` worker or `e2e/orca-host`:

```bash
npm run test:e2e:host
```

See [docs/testing.md](docs/testing.md) for the full list of checks, what each layer covers, the scenario matrix, known limitations and how to bump the Orca version.

### Standalone browser preview

```bash
npm --workspace=@graphify-studio/ui run dev
```

### Orca dev mode (live reload)

Validate and check the plugin first:

```bash
orca plugin validate . --json
orca plugin check . --json
orca plugin test hosts/orca --json
```

Then load it for development. `orca plugin dev load` prints an approval fingerprint after you review the requested access; pass it back when asked.

```bash
orca plugin dev load .
# or reload on every change:
orca plugin dev watch .
# open the panel, or the full-size editor on a graph.json:
orca plugin open local.graphify-studio --panel graphify-sidebar
orca plugin open local.graphify-studio --editor /path/to/repo/graphify-out/graph.json
```

Dev mode skips `node_modules/` and `.orca/`. `orca plugin install <dir>` and `orca plugin inspect <dir>` hash every file on disk, so for a non-dev install use the GitHub install or a clean export without `node_modules/`.

### Architecture

Graphify Studio is built once in shared TypeScript packages and packaged for both Orca and VS Code. It works offline: no CDN and no `eval`.

```text
graphify-studio/
├── orca-plugin.json # Orca plugin manifest (manifestVersion 2, trusted-worker)
├── LICENSE
├── packages/
│   ├── protocol/   # Typed RPC DTOs, events, and HostBridge interface
│   ├── core/       # GraphIndex, loader, cycle detector, context packets, sub-450 KB pagination
│   └── ui/         # React + Sigma.js + React Flow + ELKjs (zero CDN, zero eval)
└── hosts/
    ├── orca/       # Orca trusted-worker plugin (worker, stdio MCP server, built dist/)
    └── vscode/     # VS Code extension (panel, sidebar, editor, CodeLens, cursor sync, chat bridge)
```

Context packets and the prompt templates live in `packages/core/src/context-packet.ts`. The MCP server (`graphify-studio`, entry `hosts/orca/dist/mcp.mjs`) is declared in `orca-plugin.json` and is registered by Orca when the plugin is installed.

## License

[MIT](LICENSE)

import * as esbuild from 'esbuild';
import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const nodeBuiltins = new Set(builtinModules);

const nodeBuiltinPrefix = {
  name: 'node-builtin-prefix',
  setup(build) {
    build.onResolve({ filter: /^[^./]/ }, (args) => {
      if (args.path === 'orca' || args.path.startsWith('orca/')) return;
      const bare = args.path.startsWith('node:') ? args.path.slice(5) : args.path;
      if (!nodeBuiltins.has(bare)) return;
      return { path: `node:${bare}`, external: true };
    });
  }
};

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');

function readPluginVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.resolve(root, '../../orca-plugin.json'), 'utf8'));
  if (typeof pkg.version !== 'string' || pkg.version.length === 0) {
    throw new Error('hosts/orca/package.json is missing a version');
  }
  if (pkg.version !== manifest.version) {
    throw new Error(
      `hosts/orca/package.json version ${pkg.version} does not match orca-plugin.json version ${manifest.version}`
    );
  }
  return pkg.version;
}

const pluginVersion = readPluginVersion();

const pluginVersionModule = {
  name: 'plugin-version',
  setup(build) {
    build.onResolve({ filter: /^plugin-version$/ }, () => ({
      path: 'plugin-version',
      namespace: 'plugin-version'
    }));
    build.onLoad({ filter: /.*/, namespace: 'plugin-version' }, () => ({
      contents: `export const PLUGIN_VERSION = ${JSON.stringify(pluginVersion)};\n`,
      loader: 'js'
    }));
  }
};

const bundle = {
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  external: ['node:*', 'orca', 'orca/*'],
  plugins: [nodeBuiltinPrefix],
  sourcemap: true
};

await esbuild.build({
  ...bundle,
  entryPoints: [path.join(root, 'src/worker.ts')],
  outfile: path.join(dist, 'worker.mjs')
});

await esbuild.build({
  ...bundle,
  plugins: [...bundle.plugins, pluginVersionModule],
  entryPoints: [path.join(root, 'src/mcp.ts')],
  outfile: path.join(dist, 'mcp.mjs')
});

fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(
  path.join(dist, 'worker.d.mts'),
  `import type { OrcaWorkerApi } from 'orca/worker';
export default function activate(orca: OrcaWorkerApi): Promise<void>;
export function deactivate(): void;
`,
  'utf8'
);

fs.writeFileSync(
  path.join(dist, 'mcp.d.mts'),
  `export const SERVER_INFO: { readonly name: string; readonly version: string };
export interface McpJsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: unknown;
}
export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}
export function handleMcpRequest(req: McpJsonRpcRequest): Promise<McpJsonRpcResponse | null>;
`,
  'utf8'
);

const uiSrc = path.resolve(root, '../../packages/ui/dist');
const uiDest = path.join(dist, 'ui');
if (fs.existsSync(uiSrc)) {
  fs.rmSync(uiDest, { recursive: true, force: true });
  fs.cpSync(uiSrc, uiDest, { recursive: true });
}
fs.mkdirSync(uiDest, { recursive: true });

if (!fs.existsSync(path.join(uiDest, 'panel.html'))) {
  fs.writeFileSync(path.join(uiDest, 'panel.html'), placeholderHtml('panel', false), 'utf8');
}
if (!fs.existsSync(path.join(uiDest, 'editor.html'))) {
  fs.writeFileSync(path.join(uiDest, 'editor.html'), placeholderHtml('editor', true), 'utf8');
}

function placeholderHtml(surface, callDocumentGet) {
  const boot = callDocumentGet
    ? `<script>
      (function () {
        var docApi = window.orca && window.orca.document;
        if (docApi && typeof docApi.get === 'function') {
          docApi.get();
        }
      })();
    </script>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Graphify Studio</title>
</head>
<body data-surface="${surface}">
  <p>Graphify Studio UI is not built yet.</p>
  ${boot}
</body>
</html>
`;
}

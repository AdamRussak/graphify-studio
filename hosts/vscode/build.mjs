import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');

await esbuild.build({
  entryPoints: [path.join(root, 'src/extension.ts')],
  outfile: path.join(dist, 'extension.js'),
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  external: ['vscode'],
  sourcemap: true
});

const uiSrc = path.resolve(root, '../../packages/ui/dist');
const uiDest = path.join(dist, 'ui');
if (fs.existsSync(uiSrc)) {
  fs.rmSync(uiDest, { recursive: true, force: true });
  fs.cpSync(uiSrc, uiDest, { recursive: true });
}
fs.mkdirSync(uiDest, { recursive: true });

if (!fs.existsSync(path.join(uiDest, 'panel.html'))) {
  fs.writeFileSync(path.join(uiDest, 'panel.html'), placeholderHtml('panel'), 'utf8');
}
if (!fs.existsSync(path.join(uiDest, 'editor.html'))) {
  fs.writeFileSync(path.join(uiDest, 'editor.html'), placeholderHtml('editor'), 'utf8');
}

function placeholderHtml(surface) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Graphify Studio</title>
</head>
<body data-surface="${surface}">
  <p>Graphify Studio UI is not built yet.</p>
</body>
</html>
`;
}

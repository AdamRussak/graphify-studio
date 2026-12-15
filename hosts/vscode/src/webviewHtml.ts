import fs from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';

export type WebviewSurface = 'panel' | 'editor';

export interface WebviewLike {
  cspSource: string;
  asWebviewUri(uri: vscode.Uri): { toString(): string };
}

const CSP = (cspSource: string) =>
  `default-src 'none'; style-src ${cspSource} 'unsafe-inline'; script-src ${cspSource}; img-src ${cspSource} data: blob:; font-src ${cspSource};`;

export function renderWebviewHtml(options: {
  extensionPath: string;
  webview: WebviewLike;
  surface: WebviewSurface;
}): string {
  const uiDir = path.join(options.extensionPath, 'dist', 'ui');
  const fileName = options.surface === 'editor' ? 'editor.html' : 'panel.html';
  const filePath = path.join(uiDir, fileName);
  const html = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : fallbackHtml(options.surface);
  const rewritten = rewriteAssetUrls(html, uiDir, options.webview);
  return injectDocumentHints(rewritten, options.webview.cspSource, options.surface);
}

function fallbackHtml(surface: WebviewSurface): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Graphify Studio</title>
</head>
<body data-surface="${surface}">
  <p>Graphify Studio UI is not built yet.</p>
</body>
</html>`;
}

function rewriteAssetUrls(html: string, uiDir: string, webview: WebviewLike): string {
  return html.replace(/(["'])(\.\/assets\/[^"']+)\1/g, (_match, quote: string, relative: string) => {
    const absolute = path.resolve(uiDir, relative);
    const webUri = webview.asWebviewUri(vscode.Uri.file(absolute));
    return `${quote}${webUri.toString()}${quote}`;
  });
}

function injectDocumentHints(html: string, cspSource: string, surface: WebviewSurface): string {
  const policy = CSP(cspSource);
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
  let next = html;
  if (/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*>/i.test(next)) {
    next = next.replace(/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*>/i, meta);
  } else if (/<head[^>]*>/i.test(next)) {
    next = next.replace(/<head[^>]*>/i, (head) => `${head}\n${meta}`);
  } else {
    next = `${meta}\n${next}`;
  }

  if (/<body[^>]*>/i.test(next)) {
    next = next.replace(/<body([^>]*)>/i, (_match, attrs: string) => {
      if (/data-surface=/.test(attrs)) {
        const replaced = attrs.replace(/data-surface=(["']).*?\1/, `data-surface="${surface}"`);
        return `<body${replaced}>`;
      }
      return `<body data-surface="${surface}"${attrs}>`;
    });
  } else {
    next += `\n<body data-surface="${surface}"></body>`;
  }
  return next;
}

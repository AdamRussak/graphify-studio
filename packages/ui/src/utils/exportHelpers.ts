import type { Edge, Node } from '@xyflow/react';
import { DAG_NODE_HEIGHT, DAG_NODE_WIDTH, type FlowNodeCardData } from './flowTransform.js';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function serializeDagToSvg(
  nodes: Array<Node<FlowNodeCardData>>,
  edges: Edge[],
  title = 'Graphify Call-Flow DAG'
): string {
  const padding = 40;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const n of nodes) {
    minX = Math.min(minX, n.position.x);
    minY = Math.min(minY, n.position.y);
    maxX = Math.max(maxX, n.position.x + DAG_NODE_WIDTH);
    maxY = Math.max(maxY, n.position.y + DAG_NODE_HEIGHT);
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 480;
    maxY = 240;
  }

  const width = Math.max(320, Math.round(maxX - minX + padding * 2));
  const height = Math.max(200, Math.round(maxY - minY + padding * 2));
  const offsetX = padding - minX;
  const offsetY = padding - minY;

  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const edgeSvg = edges
    .map((e) => {
      const s = nodeById.get(e.source);
      const t = nodeById.get(e.target);
      if (!s || !t) return '';
      const x1 = Math.round(s.position.x + offsetX + DAG_NODE_WIDTH);
      const y1 = Math.round(s.position.y + offsetY + DAG_NODE_HEIGHT / 2);
      const x2 = Math.round(t.position.x + offsetX);
      const y2 = Math.round(t.position.y + offsetY + DAG_NODE_HEIGHT / 2);
      const midX = Math.round((x1 + x2) / 2);
      const inferred = e.animated;
      const stroke = inferred ? '#f59e0b' : '#34d399';
      const dash = inferred ? ' stroke-dasharray="5 4"' : '';
      const label = typeof e.label === 'string' ? e.label : '';
      const lx = Math.round((x1 + x2) / 2);
      const ly = Math.round((y1 + y2) / 2) - 6;
      return [
        `<path d="M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="2"${dash} marker-end="url(#gs-arrow)" />`,
        label
          ? `<text x="${lx}" y="${ly}" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="10">${escapeXml(label)}</text>`
          : ''
      ].join('');
    })
    .join('\n  ');

  const nodeSvg = nodes
    .map((n) => {
      const x = Math.round(n.position.x + offsetX);
      const y = Math.round(n.position.y + offsetY);
      const accent = n.data.communityColor || '#38bdf8';
      const role = n.data.node.role.toUpperCase();
      const filePart = n.data.node.sourceFile
        ? n.data.node.sourceFile.split('/').pop() ?? n.data.node.sourceFile
        : 'symbol';
      const loc = n.data.node.sourceLocation ? `:${n.data.node.sourceLocation}` : '';
      return [
        `<g transform="translate(${x}, ${y})">`,
        `<rect width="${DAG_NODE_WIDTH}" height="${DAG_NODE_HEIGHT}" rx="10" fill="#121826" stroke="${n.data.isFocus ? '#38bdf8' : '#334155'}" stroke-width="${n.data.isFocus ? 2 : 1}" />`,
        `<rect width="4" height="${DAG_NODE_HEIGHT}" rx="2" fill="${escapeXml(accent)}" />`,
        `<text x="14" y="26" fill="#e2e8f0" font-family="sans-serif" font-size="12" font-weight="600">${escapeXml(n.data.node.label.slice(0, 26))}</text>`,
        `<text x="${DAG_NODE_WIDTH - 10}" y="25" text-anchor="end" fill="#94a3b8" font-family="sans-serif" font-size="9" font-weight="600">${escapeXml(role)}</text>`,
        `<text x="14" y="50" fill="#94a3b8" font-family="monospace" font-size="10">${escapeXml(`${filePart}${loc}`.slice(0, 32))}</text>`,
        `<text x="14" y="70" fill="#64748b" font-family="sans-serif" font-size="10">deg ${n.data.node.degree} · hop ${n.data.node.hop}</text>`,
        `</g>`
      ].join('');
    })
    .join('\n  ');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <title>${escapeXml(title)}</title>`,
    `  <defs>`,
    `    <marker id="gs-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">`,
    `      <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />`,
    `    </marker>`,
    `  </defs>`,
    `  <rect width="${width}" height="${height}" fill="#0b0f17" />`,
    `  ${edgeSvg}`,
    `  ${nodeSvg}`,
    `</svg>`
  ].join('\n');
}

export function compositeCanvasesToPngBase64(
  canvases: HTMLCanvasElement[],
  width: number,
  height: number,
  background = '#0b0f17'
): string | null {
  if (typeof document === 'undefined' || width <= 0 || height <= 0) return null;
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  for (const layer of canvases) {
    if (layer.width > 0 && layer.height > 0) {
      ctx.drawImage(layer, 0, 0, width, height);
    }
  }
  const dataUrl = out.toDataURL('image/png');
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

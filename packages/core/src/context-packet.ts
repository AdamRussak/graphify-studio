import type {
  ContextPacketRequest,
  ContextPacketResult,
  LinkedNodeRef,
  PromptTemplateId,
  SubgraphNode
} from '@graphify-studio/protocol';
import type { GraphIndex } from './index-engine.js';

const TEMPLATE_PROMPTS: Record<Exclude<PromptTemplateId, 'none'>, string> = {
  explain: 'Explain how this code works, its responsibilities, and key dependencies based on the graph context below.',
  refactor: 'Propose a clean refactor that reduces coupling without breaking the callers and tests listed below.',
  'break-cycle': 'Break this circular dependency cleanly (e.g. extract shared types/interface or invert dependency) without changing runtime behavior.',
  tests: 'Write focused unit tests covering the target behavior, edge cases, and callers shown below.',
  trace: 'Trace the data and control flow across these symbols and identify any missing validation or brittle coupling.'
};

function fmtLocation(file?: string, loc?: string): string {
  if (!file) return 'external';
  return loc ? `${file}:${loc}` : file;
}

function fmtNodeLine(label: string, file?: string, loc?: string, extra?: string): string {
  const base = `- \`${label}\` (\`${fmtLocation(file, loc)}\`)`;
  return extra ? `${base} — ${extra}` : base;
}

function collectFiles(items: Array<{ sourceFile?: string }>): Set<string> {
  const files = new Set<string>();
  for (const item of items) {
    if (item.sourceFile) files.add(item.sourceFile);
  }
  return files;
}

function flattenLinks(groups: Record<string, LinkedNodeRef[]>): Array<{ rel: string; ref: LinkedNodeRef }> {
  const out: Array<{ rel: string; ref: LinkedNodeRef }> = [];
  for (const [rel, refs] of Object.entries(groups)) {
    for (const ref of refs) {
      out.push({ rel, ref });
    }
  }
  return out;
}

function withTemplatePrefix(template: PromptTemplateId | undefined, body: string): string {
  if (!template || template === 'none') return body;
  const prompt = TEMPLATE_PROMPTS[template];
  return prompt ? `${prompt}\n\n${body}` : body;
}

function buildFilterLine(index: GraphIndex, req: ContextPacketRequest): string {
  const parts = [index.workspaceName];
  if (req.language) parts.push(`lang=${req.language}`);
  if (req.folder) parts.push(`folder=${req.folder}/`);
  return parts.join(' · ');
}

export function buildContextPacket(index: GraphIndex, req: ContextPacketRequest): ContextPacketResult {
  const scope = buildFilterLine(index, req);
  let title = 'Graphify Context';
  const lines: string[] = [];
  let nodeCount = 0;
  const fileSet = new Set<string>();

  if (req.kind === 'node') {
    const targetId = req.nodeId ?? index.getSummary({ language: req.language, folder: req.folder }).defaultFocusNodeId;
    const detail = targetId ? index.getNodeDetail(targetId) : null;
    if (!detail) {
      return {
        title: 'Node Not Found',
        markdown: `## Graphify Context\n- Scope: \`${scope}\`\n- No matching symbol found.`,
        tokenEstimate: 16,
        nodeCount: 0,
        fileCount: 0
      };
    }

    title = `Symbol: ${detail.label}`;
    nodeCount = 1;
    if (detail.sourceFile) fileSet.add(detail.sourceFile);

    const inc = flattenLinks(detail.incoming);
    const out = flattenLinks(detail.outgoing);
    for (const item of [...inc, ...out]) {
      nodeCount += 1;
      if (item.ref.sourceFile) fileSet.add(item.ref.sourceFile);
    }

    lines.push(`## Graphify Context: \`${detail.label}\``);
    lines.push(`- **Target:** \`${fmtLocation(detail.sourceFile, detail.sourceLocation)}\` (${detail.communityLabel}, deg ${detail.degree})`);
    lines.push(`- **Scope:** ${scope}`);

    if (inc.length > 0) {
      lines.push(`- **Incoming (${inc.length}, showing up to 15):**`);
      for (const item of inc.slice(0, 15)) {
        lines.push(`  ${fmtNodeLine(item.ref.label, item.ref.sourceFile, item.ref.sourceLocation, `${item.rel} (${item.ref.confidence})`)}`);
      }
    }
    if (out.length > 0) {
      lines.push(`- **Outgoing (${out.length}, showing up to 15):**`);
      for (const item of out.slice(0, 15)) {
        lines.push(`  ${fmtNodeLine(item.ref.label, item.ref.sourceFile, item.ref.sourceLocation, `${item.rel} (${item.ref.confidence})`)}`);
      }
    }
  } else if (req.kind === 'subgraph') {
    const subMode = req.subgraphMode ?? 'ego';
    const sub = index.getSubgraph({
      workspaceId: req.workspaceId,
      mode: subMode,
      nodeId: req.nodeId,
      targetNodeId: req.targetNodeId,
      communityId: req.communityId,
      depth: req.depth ?? 2,
      language: req.language,
      folder: req.folder,
      maxNodes: 80
    });
    const focus = sub.nodes.find((n) => n.id === sub.focusId) ?? sub.nodes[0];
    title = `${subMode.toUpperCase()}: ${focus?.label ?? 'Subgraph'}`;
    nodeCount = sub.nodes.length;
    for (const f of collectFiles(sub.nodes)) fileSet.add(f);

    lines.push(`## Graphify Context: ${subMode.toUpperCase()} for \`${focus?.label ?? 'Subgraph'}\``);
    if (focus) {
      lines.push(`- **Target:** \`${fmtLocation(focus.sourceFile, focus.sourceLocation)}\` (C${focus.community}, deg ${focus.degree})`);
    }
    lines.push(`- **Scope:** ${scope} · depth ${req.depth ?? 2} · ${sub.nodes.length} nodes · ${sub.edges.length} edges`);

    const byHop = new Map<number, SubgraphNode[]>();
    const tests: SubgraphNode[] = [];
    for (const n of sub.nodes) {
      if (n.id === focus?.id) continue;
      if (n.role === 'test') tests.push(n);
      const list = byHop.get(n.hop) ?? [];
      list.push(n);
      byHop.set(n.hop, list);
    }

    for (const hop of Array.from(byHop.keys()).sort((a, b) => a - b)) {
      const group = byHop.get(hop) ?? [];
      lines.push(`- **Hop ${hop} (${group.length}, showing up to 14):**`);
      for (const n of group.slice(0, 14)) {
        lines.push(`  ${fmtNodeLine(n.label, n.sourceFile, n.sourceLocation, n.role)}`);
      }
    }

    if (tests.length > 0) {
      lines.push(`- **Tests exercising target (${tests.length}):**`);
      for (const t of tests.slice(0, 10)) {
        lines.push(`  ${fmtNodeLine(t.label, t.sourceFile, t.sourceLocation)}`);
      }
    }
  } else if (req.kind === 'community') {
    const summary = index.getSummary({ language: req.language, folder: req.folder });
    const comm = summary.communities.find((c) => c.id === req.communityId) ?? summary.communities[0];
    const sub = index.getSubgraph({
      mode: 'community',
      communityId: comm?.id,
      language: req.language,
      folder: req.folder,
      maxNodes: 60
    });
    title = comm ? `Community: ${comm.label}` : 'Community';
    nodeCount = sub.nodes.length;
    for (const f of collectFiles(sub.nodes)) fileSet.add(f);

    lines.push(`## Graphify Context: ${title}`);
    if (comm) {
      lines.push(`- **Metrics:** ${comm.nodeCount} nodes · ${comm.fileCount} files · cohesion ${Math.round(comm.cohesion * 100)}%`);
    }
    lines.push(`- **Scope:** ${scope}`);

    const members = sub.nodes.filter((n) => n.role === 'member');
    const bridges = sub.nodes.filter((n) => n.role === 'bridge');
    lines.push(`- **Top Symbols (${members.length} sampled):**`);
    for (const m of members.slice(0, 14)) {
      lines.push(`  ${fmtNodeLine(m.label, m.sourceFile, m.sourceLocation, `deg ${m.degree}`)}`);
    }
    if (bridges.length > 0) {
      lines.push(`- **Cross-Community Bridges (${bridges.length}):**`);
      for (const b of bridges.slice(0, 10)) {
        lines.push(`  ${fmtNodeLine(b.label, b.sourceFile, b.sourceLocation, `C${b.community}`)}`);
      }
    }
  } else if (req.kind === 'cycle') {
    const files = req.cycleFiles ?? [];
    title = `Import Cycle (${Math.max(0, files.length - 1)} hops)`;
    for (const f of files) fileSet.add(f);
    lines.push(`## Graphify Context: Circular Import (${files.join(' -> ')})`);
    lines.push(`- **Scope:** ${scope}`);
    for (const file of Array.from(new Set(files))) {
      const hits = index.search({ query: file, limit: 4 }).hits.filter((h) => h.sourceFile === file);
      nodeCount += hits.length;
      lines.push(`- **\`${file}\`**: ${hits.length > 0 ? hits.map((h) => `\`${h.label}\``).join(', ') : 'module file'}`);
    }
  } else if (req.kind === 'surprise') {
    const s = req.surprise;
    title = s ? `Surprise: ${s.source} -> ${s.target}` : 'Inferred Surprise';
    lines.push(`## Graphify Context: Inferred Bridge`);
    lines.push(`- **Scope:** ${scope}`);
    if (s) {
      nodeCount = 2;
      for (const f of s.sourceFiles) fileSet.add(f);
      lines.push(`- **Edge:** \`${s.source}\` --[${s.relation}]--> \`${s.target}\` (${s.confidence})`);
      if (s.sourceFiles.length > 0) {
        lines.push(`- **Files:** ${s.sourceFiles.map((f) => `\`${f}\``).join(', ')}`);
      }
      lines.push(`- **Why flagged:** ${s.why}`);
    }
  } else if (req.kind === 'pinned') {
    const ids = Array.from(new Set(req.nodeIds ?? []));
    title = `Pinned Basket (${ids.length} symbols)`;
    lines.push(`## Graphify Context: Pinned Symbols (${ids.length})`);
    lines.push(`- **Scope:** ${scope}`);

    const details = ids
      .map((id) => index.getNodeDetail(id))
      .filter((d): d is NonNullable<typeof d> => d !== null);
    nodeCount = details.length;

    for (const d of details) {
      if (d.sourceFile) fileSet.add(d.sourceFile);
      lines.push(fmtNodeLine(d.label, d.sourceFile, d.sourceLocation, `${d.communityLabel}, deg ${d.degree}`));
    }

    if (details.length >= 2) {
      lines.push(`- **Connecting Paths:**`);
      for (let i = 0; i < Math.min(details.length - 1, 4); i += 1) {
        const a = details[i];
        const b = details[i + 1];
        const pathSub = index.getSubgraph({
          mode: 'path',
          nodeId: a.id,
          targetNodeId: b.id,
          maxNodes: 20
        });
        for (const f of collectFiles(pathSub.nodes)) fileSet.add(f);
        const chain = pathSub.nodes.map((n) => `\`${n.label}\``).join(' -> ');
        lines.push(`  - \`${a.label}\` ↔ \`${b.label}\`: ${chain || 'no direct path within graph'}`);
      }
    }
  }

  const markdown = withTemplatePrefix(req.promptTemplate, lines.join('\n'));
  return {
    title,
    markdown,
    tokenEstimate: Math.max(1, Math.ceil(markdown.length / 4)),
    nodeCount,
    fileCount: fileSet.size
  };
}

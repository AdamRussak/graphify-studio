import { describe, expect, it } from 'vitest';
import type { RawGraphJson, RawGraphNode } from '@graphify-studio/protocol';
import { GraphIndex } from '../src/index.js';

// Issue #4: prefer graphify's `community_name` (written by `graphify label`)
// over the folder-derived `C<id>: <dir>` label.

function node(
  id: string,
  community: number,
  sourceFile: string,
  communityName?: string
): RawGraphNode {
  const n: RawGraphNode = {
    id,
    label: id,
    community,
    file_type: 'code',
    source_file: sourceFile,
    source_location: 'L1'
  };
  if (communityName !== undefined) n.community_name = communityName;
  return n;
}

function buildIndex(nodes: RawGraphNode[]): GraphIndex {
  const ids = nodes.map((n) => n.id);
  const links: RawGraphJson['links'] = [];
  for (let i = 0; i + 1 < ids.length; i += 1) {
    links.push({ source: ids[i], target: ids[i + 1], relation: 'calls', confidence: 'EXTRACTED' });
  }
  const raw: RawGraphJson = { nodes, links };
  return GraphIndex.fromRawText(JSON.stringify(raw), null, {
    workspaceId: 'labels-ws',
    workspaceName: 'labels',
    graphPath: null
  });
}

/** Label as exposed by getSummary() and getNodeDetail(); asserts they agree. */
function labelOf(idx: GraphIndex, cid: string, memberId: string): string | undefined {
  const fromSummary = idx.getSummary().communities.find((c) => c.id === cid)?.label;
  const fromDetail = idx.getNodeDetail(memberId)?.communityLabel;
  expect(fromDetail).toBe(fromSummary);
  return fromSummary;
}

describe('GraphIndex — community labels from graphify community_name (#4)', () => {
  it('uses a real community_name as the label, with no C<id>: prefix', () => {
    const idx = buildIndex([
      node('a1', 0, 'app/components/Card.vue', 'Card UI Primitives'),
      node('a2', 0, 'app/components/CardHeader.vue', 'Card UI Primitives')
    ]);
    expect(labelOf(idx, '0', 'a1')).toBe('Card UI Primitives');
  });

  it('falls back to the folder label when community_name is the "Community N" placeholder', () => {
    const idx = buildIndex([
      node('a1', 3, 'app/components/Card.vue', 'Community 3'),
      node('a2', 3, 'app/components/CardHeader.vue', 'Community 3')
    ]);
    expect(labelOf(idx, '3', 'a1')).toBe('C3: app/components');
  });

  it('falls back to the folder label when community_name is missing', () => {
    const idx = buildIndex([
      node('a1', 0, 'src/alpha/entry.ts'),
      node('a2', 0, 'src/alpha/helper.ts')
    ]);
    expect(labelOf(idx, '0', 'a1')).toBe('C0: src/alpha');
  });

  it('falls back to the folder label when community_name is whitespace-only', () => {
    const idx = buildIndex([
      node('a1', 0, 'src/alpha/entry.ts', '   '),
      node('a2', 0, 'src/alpha/helper.ts', '\t\n ')
    ]);
    expect(labelOf(idx, '0', 'a1')).toBe('C0: src/alpha');
  });

  it('trims surrounding whitespace from community_name', () => {
    const idx = buildIndex([
      node('a1', 0, 'src/alpha/entry.ts', '  Admin List Views \n'),
      node('a2', 0, 'src/alpha/helper.ts', '  Admin List Views \n')
    ]);
    expect(labelOf(idx, '0', 'a1')).toBe('Admin List Views');
  });

  it('gives each community its own community_name', () => {
    const idx = buildIndex([
      node('a1', 0, 'app/components/Card.vue', 'Card UI Primitives'),
      node('a2', 0, 'app/components/CardHeader.vue', 'Card UI Primitives'),
      node('b1', 1, 'app/components/AdminList.vue', 'Admin List Views'),
      node('b2', 1, 'app/components/AdminRow.vue', 'Admin List Views')
    ]);
    expect(labelOf(idx, '0', 'a1')).toBe('Card UI Primitives');
    expect(labelOf(idx, '1', 'b1')).toBe('Admin List Views');
  });
});

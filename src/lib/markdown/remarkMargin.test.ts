import { describe, expect, test } from 'vitest';
import type { Root } from 'mdast';
import { visit } from 'unist-util-visit';
import { createBaseParser } from './parse';
import { remarkMargin, type RemarkMarginOptions } from './remarkMargin';

const opts: RemarkMarginOptions = {
  files: [{ id: 'f1', name: 'Earth.md' }],
  imageUrl: (rel) => `img:${rel}`,
  embed: () => null,
};

function run(text: string, o: RemarkMarginOptions = opts): Root {
  const proc = createBaseParser().use(remarkMargin, o);
  return proc.runSync(proc.parse(text), text) as Root;
}

function collect(tree: Root, type: string): unknown[] {
  const out: unknown[] = [];
  visit(tree, (node) => {
    if (node.type === type) out.push(node);
  });
  return out;
}

describe('remarkMargin', () => {
  test('replaces [[Name]] with a wikilink node', () => {
    const [node] = collect(run('a [[Earth]] b'), 'wikilink') as { data: { hName: string; hProperties: Record<string, unknown> } }[];
    expect(node?.data.hName).toBe('a');
    expect(node?.data.hProperties).toMatchObject({ className: ['wikilink'], dataName: 'Earth', dataId: 'f1' });
  });

  test('replaces #tag with a hashtag node and keeps surrounding text', () => {
    const tree = run('a #tag b');
    const para = tree.children[0];
    expect(para?.type).toBe('paragraph');
    if (para?.type !== 'paragraph') return;
    expect(para.children.map((c) => c.type)).toEqual(['text', 'hashtag', 'text']);
    expect(collect(tree, 'hashtag')).toHaveLength(1);
  });

  test('lowercases the data-tag value', () => {
    const [node] = collect(run('#Draft'), 'hashtag') as { data: { hProperties: Record<string, unknown> } }[];
    expect(node?.data.hProperties.dataTag).toBe('draft');
  });

  test('turns an image path paragraph into a figure node', () => {
    const tree = run('/a.png');
    expect(tree.children[0]?.type).toBe('figure');
  });

  test('turns a missing embed into a missing paragraph', () => {
    const tree = run('/x.md');
    const node = tree.children[0] as { type: string; data?: { hProperties?: Record<string, unknown> } };
    expect(node.type).toBe('paragraph');
    expect(node.data?.hProperties).toEqual({ className: ['missing'] });
  });

  test('marks task list items with a position node', () => {
    const tree = run('- [ ] a');
    const [task] = collect(tree, 'taskCheckbox') as { data: { hProperties: Record<string, unknown> } }[];
    expect(task?.data.hProperties).toMatchObject({ type: 'checkbox', checked: false, dataPos: 3 });
    expect(collect(tree, 'listItem')).toHaveLength(1);
  });

  test('does not call embed for nested embeds', () => {
    let calls = 0;
    const o: RemarkMarginOptions = {
      ...opts,
      embed: (name) => {
        calls += 1;
        return name === 'Outer.md' ? { kind: 'doc', name, text: '/Inner.md' } : null;
      },
    };
    run('/Outer.md', o);
    expect(calls).toBe(1);
  });
});

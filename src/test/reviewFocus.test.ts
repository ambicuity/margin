/**
 * The plan's Review Focus cases, checked end to end across every layer that
 * reads the text (counts, outline, preview, sidebar tags, editor marks,
 * wikilink resolution, saving), not just the engine each one started in.
 */
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { describe, expect, it } from 'vitest';
import { makeView, textsWithClass } from '../editor/testView';
import { markdownHighlight } from '../editor/extensions/markdownHighlight';
import { outline } from '../lib/markdown/outline';
import { renderMarkdown } from '../lib/markdown/render';
import { Text } from '@codemirror/state';
import { sentenceWithin } from '../lib/text/sentences';
import { rangeAt } from '../editor/extensions/focusMode';
import { resolveWikilink, backlinksFor } from '../lib/text/wikilinks';
import { wordCount } from '../lib/text/words';
import { styleIssues } from '../lib/style/styleCheck';
import { tagCounts } from '../stores/librarySelectors';
import type { Node } from '../lib/backend';

const opts = { files: [{ id: 'Research/Earth.md', name: 'Earth.md' }], imageUrl: () => null, embed: () => null };
const node = (id: string): Node => ({ id, name: id, kind: 'file', parent: '', modifiedMs: 0, createdMs: 0, size: 0 });

const LF = '# Title\n\nFirst sentence here. Second one.\n\n## Part two\n\n- item #draft\n';
const CRLF = LF.replace(/\n/g, '\r\n');
const BOM = `﻿${LF}`;

describe('Windows line endings and a UTF-8 BOM read like the LF file', () => {
  it.each([['CRLF', CRLF], ['BOM', BOM], ['BOM+CRLF', `﻿${CRLF}`]])('%s: counts, outline, preview, tags', (_, text) => {
    expect(wordCount(text)).toBe(wordCount(LF));
    expect(outline(text)).toEqual(outline(LF));
    expect(renderMarkdown(text, opts)).toBe(renderMarkdown(LF, opts));
    expect(tagCounts({ nodes: [node('a.md')], tagsMeta: {} }, { 'a.md': text })).toEqual(new Map([['draft', 1]]));
  });
});

/** Renders a 100,000-character line six times; on a loaded machine that passes 5 s. */
const SLOW_TEST_MS = 30_000;

describe('a 100,000-character line with no newline', () => {
  const longLine = 'word '.repeat(20_000);
  // Best of three: these budgets catch super-linear work, not a busy machine
  // (single timings failed when two test runs shared the CPU).
  const timed = (fn: () => unknown): number =>
    Math.min(...[0, 1, 2].map(() => {
      const start = performance.now();
      fn();
      return performance.now() - start;
    }));

  it('focus range returns within 50 ms', () => {
    expect(timed(() => sentenceWithin(longLine, 50_000))).toBeLessThan(50);
    // 20,000 lines with no blank line between them: still one quick look.
    const wall = Text.of(Array.from({ length: 20_000 }, (_, i) => `Line ${i} of a wall of text.`));
    const middle = wall.line(10_000).from + 3;
    expect(timed(() => rangeAt(wall, middle, 'sentence'))).toBeLessThan(50);
    expect(timed(() => rangeAt(wall, middle, 'paragraph'))).toBeLessThan(50);
  });

  it('style check never backtracks catastrophically', () => {
    styleIssues('warm up');
    // ~5–8 ms alone. Catastrophic regex backtracking on 100,000 characters takes
    // seconds; 250 ms catches that and tolerates a busy test runner (50 ms flaked).
    expect(timed(() => styleIssues(longLine))).toBeLessThan(250);
  });

  it('word count, tags and wikilinks stay fast on adversarial input', () => {
    const brackets = '[['.repeat(50_000);
    const hashes = '#'.repeat(100_000);
    expect(timed(() => wordCount(longLine))).toBeLessThan(50);
    expect(timed(() => tagCounts({ nodes: [node('h.md')], tagsMeta: {} }, { 'h.md': hashes }))).toBeLessThan(50);
    expect(timed(() => backlinksFor({ id: 'x', name: 'x.md' }, [{ id: 'y', name: 'y.md', text: brackets }]))).toBeLessThan(50);
  });

  it('preview and editor stay responsive on a line of unclosed [[ brackets', () => {
    const brackets = '[['.repeat(50_000);
    // What this guards against is super-linear parsing, so check how time grows
    // (doubling the input roughly doubles it; quadratic would quadruple it),
    // best of three to damp machine load. Wall time alone flaked under a busy
    // test runner (~270 ms alone, over 1 s in parallel).
    const best = (text: string): number => timed(() => renderMarkdown(text, opts));
    const half = best('[['.repeat(25_000));
    const full = best(brackets);
    expect(full / half).toBeLessThan(3);
    expect(full).toBeLessThan(5000);
    expect(timed(() => makeView({ doc: brackets, extensions: [markdown({ base: markdownLanguage }), markdownHighlight()] })))
      .toBeLessThan(1000);
  }, SLOW_TEST_MS);
});

describe('hashtags inside code and URLs are not tags anywhere', () => {
  const text = [
    'Real #draft tag.',
    'Link https://example.com/page#fragment and <https://example.com/#anchor>.',
    'Code `#notatag` inline.',
    '```',
    '#include <stdio.h>',
    '```',
  ].join('\n');

  it('sidebar tag counts', () => {
    expect([...tagCounts({ nodes: [node('a.md')], tagsMeta: {} }, { 'a.md': text }).keys()]).toEqual(['draft']);
  });

  it('preview', () => {
    const html = renderMarkdown(text, opts);
    expect(html.match(/class="[^"]*hashtag[^"]*"[^>]*>[^<]*/g)?.map((m) => m.replace(/.*>/, ''))).toEqual(['#draft']);
  });

  it('editor highlighting', () => {
    const view = makeView({ doc: text, extensions: [markdown({ base: markdownLanguage }), markdownHighlight()] });
    expect(textsWithClass(view, 'cm-hashtag')).toEqual(['#draft']);
  });
});

describe('wikilinks that differ only by case or extension resolve', () => {
  const files = [{ id: 'Research/Earth.md', name: 'Earth.md' }];

  it.each(['earth', 'EARTH', 'Earth.md', 'earth.MD', ' Earth '])('[[%s]]', (name) => {
    expect(resolveWikilink(name, files)).toBe('Research/Earth.md');
  });

  it('preview links [[earth]] to the file', () => {
    expect(renderMarkdown('See [[earth]].', opts)).toContain('data-id="Research/Earth.md"');
    expect(renderMarkdown('See [[ EARTH.md ]].', opts)).toContain('data-id="Research/Earth.md"');
    expect(renderMarkdown('See [[nowhere]].', opts)).not.toContain('data-id=');
  });

  it('backlinks count [[EARTH.md]]', () => {
    expect(backlinksFor({ id: 'Research/Earth.md', name: 'Earth.md' }, [{ id: 'n.md', name: 'n.md', text: 'see [[EARTH]]' }]))
      .toEqual(['n.md']);
    expect(backlinksFor({ id: 'Research/Earth.md', name: 'Earth.md' }, [{ id: 'm.md', name: 'm.md', text: 'see [[ earth.md ]]' }]))
      .toEqual(['m.md']);
  });
});

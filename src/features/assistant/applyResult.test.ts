import { history, undo } from '@codemirror/commands';
import { describe, expect, it } from 'vitest';
import { authorship, authorSpans } from '../../editor/extensions/authorship';
import { makeView } from '../../editor/testView';
import { applyResult } from './applyResult';

const view = (doc: string) => makeView({ doc, extensions: [history(), authorship(() => [])] });

describe('applyResult', () => {
  it('replaces the text it was given and marks the new text as AI-written', () => {
    const v = view('Hello wrold, bye.');
    expect(applyResult(v, { from: 6, to: 11, text: 'wrold' }, 'world', 'replace')).toBe(true);
    expect(v.state.doc.toString()).toBe('Hello world, bye.');
    expect(authorSpans(v.state)).toEqual([{ from: 6, to: 11, author: 'ai' }]);
    expect(v.state.selection.main).toMatchObject({ from: 6, to: 11 });
  });

  it('inserts after the text on a new paragraph (the blank line it adds is the assistant’s too)', () => {
    const v = view('First.');
    applyResult(v, { from: 0, to: 6, text: 'First.' }, 'Second.', 'insert');
    expect(v.state.doc.toString()).toBe('First.\n\nSecond.');
    expect(authorSpans(v.state)).toEqual([{ from: 6, to: 15, author: 'ai' }]);
    expect(v.state.selection.main).toMatchObject({ from: 8, to: 15 });
  });

  it('one Undo takes the whole change back, marks included, also when the length changes', () => {
    const v = view('Hello wrold.');
    applyResult(v, { from: 6, to: 11, text: 'wrold' }, 'wonderful world', 'replace');
    expect(authorSpans(v.state)).toEqual([{ from: 6, to: 21, author: 'ai' }]);
    undo(v);
    expect(v.state.doc.toString()).toBe('Hello wrold.');
    expect(authorSpans(v.state)).toEqual([]);
  });

  it('refuses when the text changed while the assistant worked', () => {
    const v = view('Hello there.');
    expect(applyResult(v, { from: 6, to: 11, text: 'wrold' }, 'world', 'replace')).toBe(false);
    expect(v.state.doc.toString()).toBe('Hello there.');
  });
});

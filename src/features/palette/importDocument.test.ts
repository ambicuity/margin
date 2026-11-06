import { beforeEach, describe, expect, it } from 'vitest';
import { sampleDocx } from '../../lib/import/sampleDocx';
import { useLibrary } from '../../stores/library';
import { setupWelcomeLibrary } from '../document/testSetup';
import { importOfficeDocument, OFFICE_RE } from './importDocument';

describe('importOfficeDocument', () => {
  let backend: Awaited<ReturnType<typeof setupWelcomeLibrary>>;
  beforeEach(async () => {
    backend = await setupWelcomeLibrary();
  });

  it('recognises Word, RTF and OpenDocument files', () => {
    expect(['a.docx', 'b.DOC', 'c.rtf', 'd.odt'].every((n) => OFFICE_RE.test(n))).toBe(true);
    expect(OFFICE_RE.test('e.md')).toBe(false);
  });

  it('turns a .docx into a Markdown document, with its images saved beside it', async () => {
    const id = await importOfficeDocument('Report.docx', new Uint8Array(await sampleDocx()), 'Research');
    expect(id).toBe('Research/Report.md');
    const text = backend.files.get(id)!;
    expect(text).toContain('# Quarterly report');
    expect(text).toMatch(/^\/Report-1\.png$/m);
    expect(backend.files.has('Research/Report-1.png')).toBe(true);
    expect(useLibrary.getState().nodes.some((n) => n.id === id)).toBe(true);
  });

  it('never overwrites: a second import gets its own names', async () => {
    const bytes = new Uint8Array(await sampleDocx());
    await importOfficeDocument('Report.docx', bytes, '');
    const second = await importOfficeDocument('Report.docx', bytes, '');
    expect(second).toBe('Report 2.md');
    expect(backend.files.get(second)).toMatch(/^\/Report-2\.png$/m);
  });

  it('old formats need the desktop app, and say so', async () => {
    await expect(importOfficeDocument('Old.doc', new Uint8Array([0xd0, 0xcf]), '')).rejects.toThrow(/desktop app/);
  });
});

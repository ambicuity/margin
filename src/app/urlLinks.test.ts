import { beforeEach, describe, expect, it } from 'vitest';
import { useEditor } from '../stores/editor';
import { useLibrary } from '../stores/library';
import { useSettings } from '../stores/settings';
import { useView } from '../stores/view';
import { setupWelcomeLibrary } from '../features/document/testSetup';
import { handleMarginLink, handleUrls } from './urlLinks';

describe('handleMarginLink', () => {
  let backend: Awaited<ReturnType<typeof setupWelcomeLibrary>>;
  beforeEach(async () => {
    backend = await setupWelcomeLibrary();
  });

  it('new: creates the document at the top of the library, fills it and opens it', async () => {
    await handleMarginLink({ action: 'new', text: 'From Shortcuts', title: 'Inbox' });
    expect(backend.files.get('Inbox.md')).toBe('From Shortcuts');
    expect(useEditor.getState().activeId).toBe('Inbox.md');
    await handleMarginLink({ action: 'new', text: 'Again', title: 'Inbox' });
    expect(backend.files.get('Inbox 2.md')).toBe('Again');
  });

  it('new without a title is Untitled', async () => {
    await handleMarginLink({ action: 'new', text: '', title: null });
    expect(useEditor.getState().activeId).toMatch(/^Untitled( \d+)?\.md$/);
  });

  it('open: opens a library document; a missing one is reported', async () => {
    await handleMarginLink({ action: 'open', path: 'Research/Earth.md' });
    expect(useEditor.getState().activeId).toBe('Research/Earth.md');
    await handleMarginLink({ action: 'open', path: 'Nope.md' });
    expect(useView.getState().toast).toBe('“Nope.md” isn’t in your library');
  });

  it('search: opens the command palette on the query', async () => {
    await handleMarginLink({ action: 'search', query: 'rabbit' });
    expect(useView.getState().pop).toBe('palette');
    expect(useView.getState().paletteSeed).toBe('rabbit');
  });

  describe('write', () => {
    const TOKEN = 'a'.repeat(32);
    const write = (path: string, text: string, mode: 'append' | 'prepend' | 'replace', token = TOKEN, open = false) =>
      handleMarginLink({ action: 'write', path, text, mode, token, open });
    beforeEach(() => useSettings.setState({ automationToken: TOKEN }));

    it('needs the token from Settings; without it nothing changes', async () => {
      const before = backend.files.get('Welcome.md');
      await write('Welcome.md', 'x', 'replace', 'wrong');
      expect(backend.files.get('Welcome.md')).toBe(before);
      expect(useView.getState().toast).toMatch(/Settings ▸ Automation/);
      useSettings.setState({ automationToken: '' });
      await write('Welcome.md', 'x', 'replace', '');
      expect(backend.files.get('Welcome.md')).toBe(before);
    });

    it('appends on a new line, creating the document when missing', async () => {
      await write('Diary.md', 'Monday', 'append');
      expect(backend.files.get('Diary.md')).toBe('Monday');
      await write('Diary.md', 'Tuesday', 'append');
      expect(backend.files.get('Diary.md')).toBe('Monday\nTuesday');
      expect(useView.getState().toast).toBe('Added to “Diary.md”');
    });

    it('prepends and replaces', async () => {
      backend.files.set('Log.md', 'old');
      await useLibrary.getState().refresh();
      await write('Log.md', 'first', 'prepend');
      expect(backend.files.get('Log.md')).toBe('first\nold');
      await write('Log.md', 'all new', 'replace');
      expect(backend.files.get('Log.md')).toBe('all new');
    });

    it('creates only inside folders that exist', async () => {
      await write('Research/Notes.md', 'n', 'append');
      expect(backend.files.get('Research/Notes.md')).toBe('n');
      await write('Nowhere/Notes.md', 'n', 'append');
      expect(backend.files.has('Nowhere/Notes.md')).toBe(false);
      expect(useView.getState().toast).toMatch(/Nowhere/);
    });

    it('an open document changes through the editor, so it is undoable and saved', async () => {
      await useEditor.getState().open('Welcome.md');
      const before = useEditor.getState().texts['Welcome.md']!;
      await write('Welcome.md', 'P.S.', 'append');
      expect(useEditor.getState().texts['Welcome.md']).toBe(`${before}\nP.S.`);
      expect(backend.files.get('Welcome.md')).toBe(`${before}\nP.S.`);
    });

    it('open=1 opens the document afterwards', async () => {
      await write('Diary.md', 'x', 'append', TOKEN, true);
      expect(useEditor.getState().activeId).toBe('Diary.md');
    });
  });
});

describe('links one at a time', () => {
  it('open finds a document without its .md', async () => {
    await setupWelcomeLibrary();
    await handleMarginLink({ action: 'open', path: 'Research/Earth' });
    expect(useEditor.getState().activeId).toBe('Research/Earth.md');
  });

  it('links that arrive together never pick the same new name', async () => {
    const backend = await setupWelcomeLibrary();
    await Promise.all([handleUrls(['margin://new?title=Quick&text=a']), handleUrls(['margin://new?title=Quick&text=b'])]);
    expect([backend.files.get('Quick.md'), backend.files.get('Quick 2.md')]).toEqual(['a', 'b']);
  });
});

describe('links on the phone layout', () => {
  it('open shows the document, even the one already open', async () => {
    const { useStack } = await import('../features/shell/stack');
    await setupWelcomeLibrary();
    await handleMarginLink({ action: 'open', path: 'Research/Earth' });
    useStack.getState().show('list');
    await handleMarginLink({ action: 'open', path: 'Research/Earth' });
    expect(useStack.getState().screen).toBe('document');
  });
});

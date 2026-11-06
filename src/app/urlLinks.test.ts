import { beforeEach, describe, expect, it } from 'vitest';
import { useEditor } from '../stores/editor';
import { useView } from '../stores/view';
import { setupWelcomeLibrary } from '../features/document/testSetup';
import { handleMarginLink } from './urlLinks';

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
});

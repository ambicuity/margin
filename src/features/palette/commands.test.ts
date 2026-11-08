import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import registry from './commandIds.json';
import { buildCommands, findCommand, runCommand } from './commands';
import { setPlatformForTests } from '../../platform';
import { kbdGlyphs, parseAccelerator } from './accelerators';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { loadLibrary, resetStores } from '../../test/stores';
import { setBackendForTests } from '../../lib/backend';

const byId = (id: string) => buildCommands().find((c) => c.id === id)!;

describe('buildCommands', () => {
  beforeEach(async () => {
    resetStores();
    await loadLibrary();
  });
  afterEach(() => setBackendForTests(null));

  it('has one Command for every registry id, in order', () => {
    expect(buildCommands().map((c) => c.id)).toEqual(registry.commands.map((c) => c.id));
  });

  it('renders accelerators as macOS glyphs', () => {
    expect(byId('newFolder').kbd).toBe('⇧⌘N');
    expect(byId('heading1').kbd).toBe('⌥⌘1');
    expect(byId('previousTab').kbd).toBe('⌃⇧⇥');
    expect(byId('biggerText').kbd).toBe('⌘=');
    expect(byId('about').kbd).toBe('');
  });

  it('parses accelerators into chords', () => {
    expect(parseAccelerator('CmdOrCtrl+Alt+F')).toEqual({ meta: true, shift: false, alt: true, ctrl: false, key: 'f' });
    expect(parseAccelerator('Ctrl+Shift+Tab')).toEqual({ meta: false, shift: true, alt: false, ctrl: true, key: 'tab' });
    expect(kbdGlyphs('CmdOrCtrl+Shift+L')).toBe('⇧⌘L');
  });

  it('runCommand("newDoc") creates a file and opens it', async () => {
    const before = useLibrary.getState().nodes.length;
    await runCommand('newDoc');
    const { nodes } = useLibrary.getState();
    expect(nodes.length).toBe(before + 1);
    expect(useEditor.getState().activeId).toMatch(/Untitled.*\.md$/);
  });

  it('toggleSidebar flips useView.sidebar and reports checked()', async () => {
    expect(byId('toggleSidebar').checked?.()).toBe(true);
    await runCommand('toggleSidebar');
    expect(useView.getState().sidebar).toBe(false);
    expect(byId('toggleSidebar').checked?.()).toBe(false);
  });

  it('bold with no editor mounted flashes a hint', async () => {
    await runCommand('bold');
    expect(useView.getState().toast).toBe('Switch to the editor to format text');
  });

  it('toggleFavorite relabels dynamically', async () => {
    expect(byId('toggleFavorite').dynamicLabel?.()).toBe('Add to Favorites');
    await runCommand('toggleFavorite');
    expect(useLibrary.getState().favorites).toContain('Welcome.md');
    expect(byId('toggleFavorite').dynamicLabel?.()).toBe('Remove from Favorites');
  });

  it('settings toggles write to useSettings', async () => {
    await runCommand('toggleSmartQuotes');
    expect(useSettings.getState().smartQuotes).toBe(false);
    await runCommand('biggerText');
    expect(useSettings.getState().fontSize).toBe(18);
    await runCommand('actualSize');
    expect(useSettings.getState().fontSize).toBe(17);
  });

  it('opens popovers for palette, search, settings and history', async () => {
    await runCommand('commandPalette');
    expect(useView.getState().pop).toBe('palette');
    await runCommand('find');
    expect(useView.getState().pop).toBe('search');
    await runCommand('settings');
    expect(useView.getState().pop).toBe('prefs');
    await runCommand('versionHistory');
    expect(useView.getState().pop).toBe('history');
  });

  it('about flashes and unknown ids are ignored', async () => {
    await runCommand('about');
    expect(useView.getState().toast).toBe('Margin: a quiet place to write');
    await expect(runCommand('nope')).resolves.toBeUndefined();
  });

  it('goRecents, goTrash and goRoot set the cwd', async () => {
    await runCommand('goRecents');
    expect(useLibrary.getState().cwd).toBe('recents');
    await runCommand('goTrash');
    expect(useLibrary.getState().cwd).toBe('trash');
    await runCommand('goRoot');
    expect(useLibrary.getState().cwd).toBe('');
  });

  it('back is disabled without history', () => {
    expect(byId('back').disabled?.()).toBe(true);
  });

describe('distraction free', () => {
  beforeEach(async () => {
    resetStores();
    await loadLibrary();
  });
  afterEach(() => setBackendForTests(null));

  it('toggles the mode and full screen together, with ⇧⌘↩', async () => {
    const calls: boolean[] = [];
    const { getBackend } = await import('../../lib/backend');
    setBackendForTests({ ...getBackend(), setFullscreen: async (on: boolean) => { calls.push(on); } });
    expect(byId('toggleDistractionFree').kbd).toBe('⇧⌘↩');
    await runCommand('toggleDistractionFree');
    expect(useView.getState().zen).toBe(true);
    expect(byId('toggleDistractionFree').checked?.()).toBe(true);
    await runCommand('toggleDistractionFree');
    expect(useView.getState().zen).toBe(false);
    expect(calls).toEqual([true, false]);
  });
});

  it('Outline and Statistics are unavailable while the preview fills the window (review #7)', () => {
    const byId = (id: string) => buildCommands().find((c) => c.id === id)!;
    useView.setState({ preview: true, layout: 'full' });
    expect(byId('toggleOutline').disabled?.()).toBe(true);
    expect(byId('toggleStatistics').disabled?.()).toBe(true);
    useView.setState({ preview: true, layout: 'split' });
    expect(byId('toggleOutline').disabled?.()).toBe(false);
  });
});

describe('commands a device can’t run', () => {
  afterEach(() => setPlatformForTests(null));

  it('iPhone and iPad leave out Writing Tools, grammar and Show in Finder', () => {
    setPlatformForTests('ios');
    const ids = buildCommands().map((c) => c.id);
    for (const id of ['writingTools', 'toggleGrammar', 'revealInFinder']) expect(ids).not.toContain(id);
    expect(ids).toContain('exportWord');
    expect(ids).toContain('exportPdf');
    expect(findCommand('revealInFinder')).toBeUndefined();
  });

  it('the Mac has them all', () => {
    setPlatformForTests('macos');
    const ids = buildCommands().map((c) => c.id);
    for (const id of ['writingTools', 'toggleGrammar', 'exportPdf', 'revealInFinder']) expect(ids).toContain(id);
  });
});

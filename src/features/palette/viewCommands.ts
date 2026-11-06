/** View, Focus, Go and Help menu commands. */
import { isDarkAppearance } from '../../stores/settings';
import { isSmartCwd } from '../../stores/librarySelectors';
import { parentOf } from '../../stores/paths';
import type { Behaviors } from './commandTypes';
import { ed, flash, lib, prefs, view } from './commandContext';
import { focusEditorWhenReady } from './goToWhenReady';
import { getBackend } from '../../lib/backend';

const canGoUp = (): boolean => {
  const { cwd } = lib();
  return cwd !== '' && !isSmartCwd(cwd);
};

function togglePanel(key: 'sidebar' | 'list' | 'preview') {
  return { run: () => view().toggle(key), checked: () => view()[key] };
}

function setting(key: 'styleCheck' | 'typewriter') {
  return { run: () => prefs().set({ [key]: !prefs()[key] }), checked: () => prefs()[key] };
}

/** Only the text, full screen. Esc or ⇧⌘↩ brings the panels back as they were. */
export async function setDistractionFree(on: boolean): Promise<void> {
  if (on === view().zen) return;
  view().setZen(on);
  if (on) {
    flash('Distraction free. Press Esc to return.');
    focusEditorWhenReady();
  }
  try {
    await getBackend().setFullscreen(on);
  } catch (error) {
    console.warn('Could not change full screen', error);
  }
}

async function welcomeGuide(): Promise<void> {
  const welcome = lib().nodes.find((n) => n.kind === 'file' && n.name === 'Welcome.md');
  if (welcome) await ed().open(welcome.id);
  else flash('Welcome.md was deleted. Use Restore Sample Documents.');
}

export const VIEW_COMMANDS: Behaviors = {
  toggleSidebar: togglePanel('sidebar'),
  toggleLibrary: togglePanel('list'),
  togglePreview: {
    run: () => {
      view().toggle('preview');
      // Back from the preview, the caret returns to the text.
      if (!view().preview) focusEditorWhenReady();
    },
    checked: () => view().preview,
  },
  splitPreview: {
    run: () => {
      const v = view();
      if (v.preview && v.layout === 'split') v.setLayout('full');
      else v.set({ preview: true, layout: 'split' });
    },
    checked: () => view().preview && view().layout === 'split',
  },
  toggleSyntax: {
    run: () => prefs().set({ syntax: prefs().syntax === 'off' ? 'all' : 'off' }),
    checked: () => prefs().syntax !== 'off',
  },
  toggleStyleCheck: setting('styleCheck'),
  toggleTypewriter: setting('typewriter'),
  toggleDistractionFree: { run: () => setDistractionFree(!view().zen), checked: () => view().zen },
  toggleDark: {
    run: () => prefs().set({ appearance: isDarkAppearance(prefs().appearance) ? 'light' : 'dark' }),
    checked: () => isDarkAppearance(prefs().appearance),
  },
  commandPalette: { run: () => view().openPop('palette') },
  biggerText: { run: () => prefs().bump(1) },
  smallerText: { run: () => prefs().bump(-1) },
  actualSize: { run: () => prefs().resetFontSize() },
  focusOff: { run: () => view().setFocus('off'), checked: () => view().focus === 'off' },
  focusSentence: {
    run: () => view().setFocus(view().focus === 'sentence' ? 'off' : 'sentence'),
    checked: () => view().focus === 'sentence',
  },
  focusParagraph: { run: () => view().setFocus('paragraph'), checked: () => view().focus === 'paragraph' },
  back: { run: () => ed().back(), disabled: () => ed().hist.length === 0 },
  forward: { run: () => ed().forward(), disabled: () => ed().fwd.length === 0 },
  enclosingFolder: { run: () => { if (canGoUp()) lib().setCwd(parentOf(lib().cwd)); }, disabled: () => !canGoUp() },
  nextTab: { run: () => ed().cycleTab(1) },
  previousTab: { run: () => ed().cycleTab(-1) },
  focusLibrary: { run: () => view().set({ list: true, listFocus: true }) },
  goRecents: { run: () => lib().setCwd('recents') },
  goTrash: { run: () => lib().setCwd('trash') },
  goRoot: { run: () => lib().setCwd('') },
  welcomeGuide: { run: welcomeGuide },
};

/** Context menu for the editor text (prototype `ctxItems` editor branch). */
import { findCommand, runCommand } from '../palette/commands';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { getEditorHandle } from '../document/editorRef';
import { copyText } from '../palette/commandContext';
import { setSearchIntent } from '../palette/intents';
import { SEP, type CtxEntry } from './menuTypes';
import { t } from '../../i18n';
import type { CheckAtPointer } from '../../stores/view';
import { textChecker } from '../../lib/text/textCheck';
import { recheck } from '../../editor/extensions/textCheck';
import { TONE_LABELS, TONES, type AssistantAction } from '../../lib/ai/prompts';
import { openAssistantWith } from '../assistant/assistantIntent';

const FIND_LABEL_MAX = 18;

async function cut(): Promise<void> {
  const v = getEditorHandle()?.view;
  if (!v) return;
  const { from, to } = v.state.selection.main;
  await copyText(v.state.sliceDoc(from, to));
  v.dispatch({ changes: { from, to, insert: '' }, userEvent: 'delete.cut' });
}

async function copy(): Promise<void> {
  const v = getEditorHandle()?.view;
  if (!v) return;
  const { from, to } = v.state.selection.main;
  await copyText(v.state.sliceDoc(from, to));
}

async function paste(): Promise<void> {
  const v = getEditorHandle()?.view;
  if (!v) return;
  try {
    const text = await navigator.clipboard.readText();
    v.dispatch(v.state.replaceSelection(text), { userEvent: 'input.paste' });
  } catch {
    document.execCommand('paste');
  }
  v.focus();
}

function findLabel(sel: string): string {
  if (!sel) return t('Find…');
  const shown = sel.length > FIND_LABEL_MAX ? `${sel.slice(0, FIND_LABEL_MAX)}…` : sel.split('\n')[0];
  return t('Find “{text}”', { text: shown ?? '' });
}

/** A context-menu row that runs the same command as the menu bar, with its shortcut. */
function command(id: string): CtxEntry {
  const cmd = findCommand(id);
  return { label: cmd?.label ?? id, kbd: cmd?.kbd || undefined, run: () => runCommand(id) };
}

const ai = (label: string, action: AssistantAction): CtxEntry => ({ label, run: () => openAssistantWith(action) });

/** AI › : rewrites of the selection in the assistant, previewed before they change anything. */
function aiMenu(sel: string): CtxEntry {
  return {
    label: t('AI'),
    disabled: !sel.trim(),
    submenu: [
      ai(t('Rewrite'), { id: 'rewrite' }),
      ai(t('Improve Clarity'), { id: 'clarify' }),
      ai(t('Make Concise'), { id: 'concise' }),
      ai(t('Make Formal'), { id: 'formal' }),
      ai(t('Paraphrase'), { id: 'paraphrase' }), SEP,
      ai(t('Proofread'), { id: 'proofread' }),
      ai(t('Simplify'), { id: 'simplify' }), SEP,
      ...TONES.map((tone) => ai(TONE_LABELS[tone], { id: 'tone', tone })), SEP,
      command('assistant'),
    ],
  };
}

/** Puts `text` in place of the issue, if the text there is still what was checked. */
function correct(check: CheckAtPointer, text: string): void {
  const view = getEditorHandle()?.view;
  if (!view || view.state.sliceDoc(check.from, check.to) !== check.word) return;
  view.dispatch({ changes: { from: check.from, to: check.to, insert: text }, selection: { anchor: check.from + text.length }, userEvent: 'input.complete' });
  view.focus();
}

/** Learn or Ignore, then check the text again so the mark goes. */
const remember = (how: 'learn' | 'ignore', word: string) => async (): Promise<void> => {
  const checker = textChecker();
  const view = getEditorHandle()?.view;
  if (!checker) return;
  await (how === 'learn' ? checker.learn(word) : checker.ignore(word));
  if (view) await recheck(view);
};

const MAX_SUGGESTIONS = 6;

/** The top of the menu on a misspelling or grammar issue, as in any Mac app. */
function checkItems(check: CheckAtPointer): CtxEntry[] {
  const fixes: CtxEntry[] = check.suggestions.slice(0, MAX_SUGGESTIONS).map((s) => ({ label: s, run: () => correct(check, s) }));
  if (check.kind === 'grammar') {
    return [...(check.message ? [{ label: check.message, disabled: true }] : []), ...fixes, SEP];
  }
  return [
    ...(fixes.length ? fixes : [{ label: t('No Guesses Found'), disabled: true }]), SEP,
    { label: t('Learn Spelling'), run: remember('learn', check.word) },
    { label: t('Ignore Spelling'), run: remember('ignore', check.word) }, SEP,
  ];
}

export function editorItems(check?: CheckAtPointer): CtxEntry[] {
  const sel = getEditorHandle()?.getSelection() ?? '';
  const spell = useSettings.getState().spell;
  return [
    ...(check ? checkItems(check) : []),
    { label: t('Cut'), kbd: '⌘X', disabled: !sel, run: cut },
    { label: t('Copy'), kbd: '⌘C', disabled: !sel, run: copy },
    { label: t('Paste'), kbd: '⌘V', run: paste }, SEP,
    aiMenu(sel), SEP,
    command('bold'), command('italic'), command('link'), SEP,
    command('heading1'), command('heading2'),
    command('bulletList'), command('taskList'), command('quote'), SEP,
    { label: findLabel(sel), kbd: '⌘F', run: () => {
      setSearchIntent(sel ? { query: sel.split('\n')[0] ?? '' } : {});
      useView.getState().openPop('search');
    } },
    { label: t('Spelling'), checked: spell, run: () => useSettings.getState().set({ spell: !spell }) },
  ];
}

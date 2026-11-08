// The assistant (⌘J): actions on the selection, or the whole document, using
// the writer's own AI service. Without one it offers what runs on this Mac:
// Apple's Writing Tools and Listen. Answers are previewed before they change
// anything, and accepted text is marked as written by AI.

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { t, tn } from '../../i18n';
import { can } from '../../platform';
import { aiTransport } from '../../lib/ai/client';
import { markupChanges } from '../../lib/ai/markup';
import { wordCount } from '../../lib/text/words';
import { ACTIONS, TONE_LABELS, TONES, TRANSLATE_TO, type AssistantAction, type Tone } from '../../lib/ai/prompts';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { getEditorHandle } from '../document/editorRef';
import { copyText } from '../palette/commandContext';
import { openSettings } from '../settings/windowBridge';
import { applyResult, type AssistTarget } from './applyResult';
import { aiConfigOf, PROVIDER_NAMES, THINKING_LABELS } from './assistantConfig';
import { toggleListen } from './onDevice';
import { takeAssistantIntent } from './assistantIntent';
import { useAssistantRun } from './useAssistantRun';
import './assistant.css';

const flash = (msg: string): void => useView.getState().flash(msg);

/** The selection, or the whole document when nothing is selected. */
function captureTarget(): (AssistTarget & { whole: boolean }) | null {
  const view = getEditorHandle()?.view;
  if (!view) return null;
  const { from, to } = view.state.selection.main;
  if (from !== to) return { from, to, text: view.state.sliceDoc(from, to), whole: false };
  return { from: 0, to: view.state.doc.length, text: view.state.doc.toString(), whole: true };
}

export async function openWritingTools(): Promise<void> {
  if (!(await aiTransport().writingTools())) {
    flash(t('Writing Tools need Apple Intelligence (macOS 15.1 or later, turned on in System Settings)'));
  }
}

function OnDevice({ close }: { close(): void }) {
  return (
    <div className="assistant__section">
      <p className="assistant__hint">
        {can('writingToolsButton')
          ? t('On this Mac: Apple’s Writing Tools proofread and rewrite the selection, and Listen reads it aloud.')
          // iOS offers Writing Tools in the text menu (select text, then Writing Tools).
          : t('On this device: Listen reads the selection aloud. Apple’s Writing Tools are in the menu that appears when you select text.')}
      </p>
      <div className="assistant__actions">
        {can('writingToolsButton') && (
          <button type="button" className="assistant__chip" onClick={() => { close(); void openWritingTools(); }}>{t('Writing Tools')}</button>
        )}
        <button type="button" className="assistant__chip" onClick={() => { close(); toggleListen(); }}>{t('Listen')}</button>
      </div>
    </div>
  );
}

function Actions({ run, disabled }: { run(action: AssistantAction): void; disabled: boolean }) {
  const simple = ACTIONS.filter((a) => a.id !== 'tone' && a.id !== 'translate' && a.id !== 'ask');
  return (
    <div className="assistant__actions" role="group" aria-label={t('Actions')}>
      {simple.map((a) => (
        <button key={a.id} type="button" className="assistant__chip" disabled={disabled}
          onClick={() => run({ id: a.id as 'proofread' })}>{a.label}</button>
      ))}
      <select className="assistant__chip assistant__select" aria-label={t('Change Tone')} value="" disabled={disabled}
        onChange={(e) => run({ id: 'tone', tone: e.target.value as Tone })}>
        <option value="" disabled>{t('Change Tone…')}</option>
        {TONES.map((tone) => <option key={tone} value={tone}>{TONE_LABELS[tone]}</option>)}
      </select>
      <select className="assistant__chip assistant__select" aria-label={t('Translate')} value="" disabled={disabled}
        onChange={(e) => run({ id: 'translate', language: e.target.value })}>
        <option value="" disabled>{t('Translate…')}</option>
        {TRANSLATE_TO.map((l) => <option key={l} value={l}>{l}</option>)}
      </select>
    </div>
  );
}

export function AssistantPanel() {
  const open = useView((s) => s.pop === 'assistant');
  const closePop = useView((s) => s.closePop);
  const settings = useSettings();
  const config = aiConfigOf(settings);
  const { state, start, stop, reset } = useAssistantRun();
  const [target, setTarget] = useState<ReturnType<typeof captureTarget>>(null);
  const [lastAction, setLastAction] = useState<AssistantAction | null>(null);
  const [question, setQuestion] = useState('');
  const askRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      reset();
      return;
    }
    const captured = captureTarget();
    setTarget(captured);
    setQuestion('');
    setLastAction(null);
    // Opened from the right-click AI menu: start right away (the answer is still previewed).
    const intent = takeAssistantIntent();
    const ready = aiConfigOf(useSettings.getState());
    if (intent && ready && captured?.text.trim()) {
      setLastAction(intent);
      start(ready, intent, captured.text);
    }
    requestAnimationFrame(() => askRef.current?.focus());
  }, [open, reset, start]);

  if (!open) return null;
  const close = (): void => {
    stop();
    closePop();
    getEditorHandle()?.focus();
  };
  const empty = !target?.text.trim();
  const run = (action: AssistantAction): void => {
    if (!config || !target || empty) return;
    setLastAction(action);
    start(config, action, target.text);
  };
  const chosen = ACTIONS.find((a) => a.id === lastAction?.id)?.result ?? 'replace';
  // A stopped or cut-short answer never replaces the text: only insert or copy it.
  const mode = state.partial ? 'insert-after' : chosen;
  const accept = (how: 'replace' | 'insert'): void => {
    const view = getEditorHandle()?.view;
    if (!view || !target) return;
    if (!applyResult(view, target, state.answer, how)) {
      flash(t('The text changed while the assistant worked. Copy the answer instead.'));
      return;
    }
    close();
  };
  const onAskKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter' || !question.trim()) return;
    e.preventDefault();
    run({ id: 'ask', instruction: question });
  };
  const running = state.status === 'running';
  // Links and tags an answer drops or changes would break; name them before Replace.
  const changed = state.status === 'done' && chosen === 'replace' && target ? markupChanges(target.text, state.answer) : [];
  const notes = [state.note, changed.length > 0 ? t('Check before replacing: this answer changes {items}', { items: changed.join(', ') }) : ''].filter(Boolean);
  const words = target ? wordCount(target.text) : 0;
  const scope = !target
    ? t('No document is open')
    : target.whole
      ? tn('The whole document · {n} word', 'The whole document · {n} words', words)
      : tn('The selection · {n} word', 'The selection · {n} words', words);
  const [settingsBefore, settingsAfter] = (can('localModels')
    ? t('To use Claude, ChatGPT, Gemini or a model running on this Mac, add it in {settings}.')
    : t('To use Claude, ChatGPT or Gemini, add it in {settings}.')).split('{settings}');

  return (
    <div className="palette-backdrop" onMouseDown={close}>
      <div className="assistant" role="dialog" aria-label={t('Assistant')} onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
        <header className="assistant__head">
          <span className="assistant__title">{t('Assistant')}</span>
          <span className="assistant__scope">{scope}</span>
        </header>
        {config && target ? (
          <>
            <input ref={askRef} className="assistant__ask" aria-label={t('Ask about this text')} value={question} spellCheck={false}
              placeholder={t('Ask for anything: “make it rhyme”, “add a title”…')} onChange={(e) => setQuestion(e.target.value)} onKeyDown={onAskKey} />
            <Actions run={run} disabled={running || empty} />
            {empty && <p className="assistant__hint">{t('There’s nothing here yet. Write something, or select some text, first.')}</p>}
            {state.status !== 'idle' && (
              <section className="assistant__answer" aria-label={t('Answer')}>
                <div className="assistant__text" aria-live="polite" aria-busy={running}>{state.answer || (running ? (state.thinking ? t('Thinking…') : t('Writing…')) : '')}</div>
                {notes.length > 0 && (
                  <p className={state.status === 'error' ? 'assistant__note assistant__note--error' : 'assistant__note'} role="status">
                    {notes.join(' ')}
                  </p>
                )}
                <div className="assistant__actions">
                  {running && <button type="button" className="assistant__chip" onClick={stop}>{t('Stop')}</button>}
                  {state.status === 'done' && state.answer && (
                    <>
                      {mode === 'insert-after' ? (
                        <button type="button" className="assistant__chip assistant__chip--default" onClick={() => accept('insert')}>{t('Insert After')}</button>
                      ) : (
                        <button type="button" className="assistant__chip assistant__chip--default" onClick={() => accept(mode)}>
                          {mode === 'replace' ? t('Replace') : t('Insert')}
                        </button>
                      )}
                      {mode === 'replace' && <button type="button" className="assistant__chip" onClick={() => accept('insert')}>{t('Insert After')}</button>}
                      <button type="button" className="assistant__chip" onClick={() => void copyText(state.answer, t('Copied the answer'))}>{t('Copy')}</button>
                    </>
                  )}
                  {!running && lastAction && <button type="button" className="assistant__chip" onClick={() => run(lastAction)}>{t('Try Again')}</button>}
                </div>
              </section>
            )}
            <p className="assistant__fine">
              {config.thinking
                ? t('{service} · {model} · thinking: {level} · your text is sent to this service', {
                  service: PROVIDER_NAMES[config.provider], model: config.model || t('no model chosen'),
                  level: THINKING_LABELS[config.thinking] ?? config.thinking,
                })
                : t('{service} · {model} · your text is sent to this service', {
                  service: PROVIDER_NAMES[config.provider], model: config.model || t('no model chosen'),
                })}
            </p>
          </>
        ) : (
          target && (
            <p className="assistant__hint">
              {settingsBefore}
              <button type="button" className="assistant__link" onClick={() => { close(); openSettings(); }}>{t('Settings ▸ AI')}</button>
              {settingsAfter}
            </p>
          )
        )}
        <OnDevice close={close} />
      </div>
    </div>
  );
}

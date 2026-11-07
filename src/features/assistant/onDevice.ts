// On-device helpers shared by the assistant panel and the menu commands.

import { t } from '../../i18n';
import { detectLanguage } from '../../lib/text/language';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { getEditorHandle } from '../document/editorRef';
import { isListening, listen, stopListening } from '../speech/listen';

/** Listen: reads the selection, or the document from the caret on (from the top when the caret is at the end, where nothing follows it); again stops it. */
export function toggleListen(): void {
  if (isListening()) {
    stopListening();
    return;
  }
  const view = getEditorHandle()?.view;
  if (!view) return;
  const { from, to } = view.state.selection.main;
  const text = from !== to ? view.state.sliceDoc(from, to) : view.state.sliceDoc(from === view.state.doc.length ? 0 : from);
  const setting = useSettings.getState().language;
  const language = setting === 'auto' ? detectLanguage(view.state.doc.toString().slice(0, 20_000)) : setting;
  if (!listen(text, language)) useView.getState().flash(t('Nothing to read aloud here'));
}

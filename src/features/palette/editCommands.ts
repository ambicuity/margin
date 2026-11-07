/** Edit toggles and Format menu commands (through the live editor view). */
import {
  insertBlock, setHeading, toggleLines, type ListKind,
} from '../../editor/commands';
import { toggleInline, type InlineKind } from '../../editor/inlineFormat';
import { makeLink, toggleCodeBlock } from '../../editor/blockFormat';
import type { Behaviors } from './commandTypes';
import { formatTableAt } from '../../editor/extensions/tableEditing';
import { foldAllSections, foldSection, unfoldAllSections, unfoldSection } from '../../editor/extensions/sectionFolding';
import { copyDocument } from '../export/copyDoc';
import { openWritingTools } from '../assistant/AssistantPanel';
import { toggleListen } from '../assistant/onDevice';
import { useView } from '../../stores/view';
import { activeId, prefs, withEditor } from './commandContext';
import { insertImages } from './importFiles';

const TABLE = '| Column | Column |\n|---|---|\n| Cell | Cell |';
const lines = (kind: ListKind) => ({ run: withEditor((v) => toggleLines(v, kind)) });
const inline = (kind: InlineKind) => ({ run: withEditor((v) => v.dispatch(toggleInline(v.state, kind))) });
const block = (str: string) => ({ run: withEditor((v) => insertBlock(v, str)) });

/** Folding works on the text: not while the preview fills the window. */
const textShown = (): boolean => activeId() !== null && !(useView.getState().preview && useView.getState().layout === 'full');
const folding = (fn: Parameters<typeof withEditor>[0]) => ({ run: withEditor(fn), disabled: () => !textShown() });

export const EDIT_COMMANDS: Behaviors = {
  foldSection: folding((v) => void foldSection(v)),
  unfoldSection: folding((v) => void unfoldSection(v)),
  foldAll: folding((v) => void foldAllSections(v)),
  unfoldAll: folding((v) => void unfoldAllSections(v)),
  copyAsHtml: { run: () => copyDocument('html'), disabled: () => activeId() === null },
  copyAsRichText: { run: () => copyDocument('rich'), disabled: () => activeId() === null },
  assistant: { run: () => useView.getState().openPop('assistant'), disabled: () => activeId() === null },
  writingTools: { run: () => openWritingTools(), disabled: () => activeId() === null },
  listen: { run: () => toggleListen(), disabled: () => activeId() === null },
  toggleSpelling: { run: () => prefs().set({ spell: !prefs().spell }), checked: () => prefs().spell },
  toggleGrammar: { run: () => prefs().set({ grammar: !prefs().grammar }), checked: () => prefs().grammar },
  toggleSmartQuotes: {
    run: () => prefs().set({ smartQuotes: !prefs().smartQuotes }),
    checked: () => prefs().smartQuotes,
  },
  heading1: { run: withEditor((v) => setHeading(v, 1)) },
  heading2: { run: withEditor((v) => setHeading(v, 2)) },
  heading3: { run: withEditor((v) => setHeading(v, 3)) },
  bold: inline('bold'),
  italic: inline('italic'),
  strikethrough: inline('strike'),
  inlineCode: inline('code'),
  link: { run: withEditor((v) => v.dispatch(makeLink(v.state))) },
  bulletList: lines('ul'),
  numberedList: lines('ol'),
  taskList: lines('task'),
  quote: lines('quote'),
  codeBlock: { run: withEditor((v) => v.dispatch(toggleCodeBlock(v.state))) },
  divider: block('---'),
  insertTable: block(TABLE),
  formatTable: { run: withEditor((v) => { formatTableAt(v); }) },
  insertImage: { run: withEditor(insertImages) },
};

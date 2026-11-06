/** Edit toggles and Format menu commands (through the live editor view). */
import {
  insertBlock, insertLink, setHeading, toggleLines, wrapSelection, type ListKind,
} from '../../editor/commands';
import type { Behaviors } from './commandTypes';
import { prefs, withEditor } from './commandContext';
import { insertImages } from './importFiles';

const TABLE = '| Column | Column |\n|---|---|\n| Cell | Cell |';
const lines = (kind: ListKind) => ({ run: withEditor((v) => toggleLines(v, kind)) });
const wrap = (l: string, r: string) => ({ run: withEditor((v) => wrapSelection(v, l, r)) });
const block = (str: string) => ({ run: withEditor((v) => insertBlock(v, str)) });

export const EDIT_COMMANDS: Behaviors = {
  toggleSpelling: { run: () => prefs().set({ spell: !prefs().spell }), checked: () => prefs().spell },
  toggleSmartQuotes: {
    run: () => prefs().set({ smartQuotes: !prefs().smartQuotes }),
    checked: () => prefs().smartQuotes,
  },
  heading1: { run: withEditor((v) => setHeading(v, 1)) },
  heading2: { run: withEditor((v) => setHeading(v, 2)) },
  heading3: { run: withEditor((v) => setHeading(v, 3)) },
  bold: wrap('**', '**'),
  italic: wrap('*', '*'),
  strikethrough: wrap('~~', '~~'),
  inlineCode: wrap('`', '`'),
  link: { run: withEditor((v) => insertLink(v)) },
  bulletList: lines('ul'),
  numberedList: lines('ol'),
  taskList: lines('task'),
  quote: lines('quote'),
  codeBlock: block('```\ncode\n```'),
  divider: block('---'),
  insertTable: block(TABLE),
  insertImage: { run: withEditor(insertImages) },
};

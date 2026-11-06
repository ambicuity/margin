import { makeView } from '../testView';
import { formatTableAt, tableEnter, tableTab } from './tableEditing';

const TABLE = '| Name | Words |\n|---|---|\n| Alice | 2,183 |';
const at = (doc: string, needle: string) => doc.indexOf(needle);
const selected = (view: ReturnType<typeof makeView>) => {
  const { from, to } = view.state.selection.main;
  return view.state.sliceDoc(from, to);
};

describe('table editing', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  test('Tab aligns the table and selects the next cell', () => {
    const view = makeView({ doc: TABLE, anchor: at(TABLE, 'Name') });
    expect(tableTab(1)(view)).toBe(true);
    expect(view.state.doc.toString()).toBe('| Name  | Words |\n| ----- | ----- |\n| Alice | 2,183 |');
    expect(selected(view)).toBe('Words');
    tableTab(1)(view);
    expect(selected(view)).toBe('Alice');
  });

  test('Shift-Tab goes back, and stays put in the first cell', () => {
    const view = makeView({ doc: TABLE, anchor: at(TABLE, '2,183') });
    tableTab(-1)(view);
    expect(selected(view)).toBe('Alice');
    tableTab(-1)(view);
    expect(selected(view)).toBe('Words');
    tableTab(-1)(view);
    tableTab(-1)(view);
    expect(selected(view)).toBe('Name');
  });

  test('Tab in the last cell adds a row', () => {
    const view = makeView({ doc: TABLE, anchor: at(TABLE, '2,183') + 2 });
    tableTab(1)(view);
    expect(view.state.doc.toString().split('\n')).toHaveLength(4);
    expect(view.state.doc.line(4).text).toBe('|       |       |');
    expect(view.state.selection.main.head).toBe(view.state.doc.line(4).from + 2);
  });

  test('Return adds a row below; Return in an empty last row leaves the table', () => {
    const view = makeView({ doc: TABLE, anchor: TABLE.length });
    expect(tableEnter(view)).toBe(true);
    expect(view.state.doc.lines).toBe(4);
    expect(tableEnter(view)).toBe(true);
    expect(view.state.doc.toString()).toBe('| Name  | Words |\n| ----- | ----- |\n| Alice | 2,183 |\n');
    expect(view.state.selection.main.head).toBe(view.state.doc.length);
  });

  test('outside a table, Tab and Return do their usual job', () => {
    const view = makeView({ doc: 'Plain text', anchor: 3 });
    expect(tableTab(1)(view)).toBe(false);
    expect(tableEnter(view)).toBe(false);
  });

  test('Format Table aligns without moving the caret off its cell', () => {
    const view = makeView({ doc: TABLE, anchor: at(TABLE, 'Alice') + 1 });
    expect(formatTableAt(view)).toBe(true);
    expect(view.state.doc.line(1).text).toBe('| Name  | Words |');
    expect(view.state.sliceDoc(view.state.selection.main.head - 1, view.state.selection.main.head + 1)).toBe('Al');
  });
});

// Nested folder list for the title popover's "Where" field.

import { useMemo } from 'react';
import type { Node } from '../../lib/backend';
import { foldersIn, useLibrary } from '../../stores/library';
import { rootName } from '../../stores/librarySelectors';
import { t } from '../../i18n';

interface Row {
  id: string;
  label: string;
  depth: number;
}

function walk(nodes: Node[], parent: string, depth: number, out: Row[]): void {
  for (const folder of foldersIn({ nodes }, parent)) {
    out.push({ id: folder.id, label: folder.name, depth });
    walk(nodes, folder.id, depth + 1, out);
  }
}

export function folderRows(nodes: Node[], root: string): Row[] {
  const rows: Row[] = [{ id: '', label: rootName(root), depth: 0 }];
  walk(nodes, '', 1, rows);
  return rows;
}

interface WherePickerProps {
  docId: string;
  parent: string;
  onPicked(): void;
}

const INDENT_PX = 16;
const BASE_PAD_PX = 8;

export function WherePicker({ docId, parent, onPicked }: WherePickerProps) {
  const nodes = useLibrary((s) => s.nodes);
  const root = useLibrary((s) => s.root);
  const moveNode = useLibrary((s) => s.moveNode);
  const rows = useMemo(() => folderRows(nodes, root), [nodes, root]);
  return (
    <div className="where-picker" role="listbox" aria-label={t('Move to folder')}>
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          role="option"
          aria-selected={row.id === parent}
          className="where-picker__row"
          style={{ paddingLeft: BASE_PAD_PX + row.depth * INDENT_PX }}
          onClick={() => {
            onPicked();
            void moveNode(docId, row.id);
          }}
        >
          <span className="where-picker__check" aria-hidden="true">{row.id === parent ? '✓' : ''}</span>
          <span className="where-picker__label">{row.label}</span>
        </button>
      ))}
    </div>
  );
}

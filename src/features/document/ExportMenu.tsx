// Share/export button and its "Export as" menu.

import { useRef } from 'react';
import { useView } from '../../stores/view';
import { exportDoc } from '../export/exportDoc';
import { IconButton } from '../shared/IconButton';
import { MenuItem } from '../shared/MenuItem';
import { Popover } from '../shared/Popover';
import { anchorOf } from './anchor';
import { ShareIcon } from './icons';

type ExportKind = 'html' | 'md' | 'docx' | 'pdf';

const EXPORT_OPTIONS: { kind: ExportKind; label: string; kbd?: string }[] = [
  { kind: 'html', label: 'HTML' },
  { kind: 'md', label: 'Markdown' },
  { kind: 'docx', label: 'Word (.docx)' },
  { kind: 'pdf', label: 'PDF', kbd: '⌘P' },
];

export function ExportMenu() {
  const pop = useView((s) => s.pop);
  const openPop = useView((s) => s.openPop);
  const closePop = useView((s) => s.closePop);
  const flash = useView((s) => s.flash);
  const anchor = useRef<HTMLDivElement | null>(null);
  const open = pop === 'export';

  const run = (kind: ExportKind) => {
    closePop();
    exportDoc(kind).catch((error: unknown) => {
      console.error(`Export as ${kind} failed`, error);
      flash('Couldn’t export the document');
    });
  };

  return (
    <div ref={anchor} className="export-menu">
      <IconButton className="doc-btn" label="Export" aria-haspopup="menu" aria-expanded={open} title="Export  ⌘E" onClick={() => (open ? closePop() : openPop('export'))}>
        <ShareIcon />
      </IconButton>
      {open && (
        <Popover label="Export as" onClose={closePop} anchor={anchorOf(anchor)} align="right" ignoreRef={anchor} className="doc-menu">
          <div className="popover__heading">Export as</div>
          {EXPORT_OPTIONS.map((o) => (
            <MenuItem key={o.kind} label={o.label} kbd={o.kbd} onSelect={() => run(o.kind)} />
          ))}
        </Popover>
      )}
    </div>
  );
}

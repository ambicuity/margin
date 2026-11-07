import type { MouseEvent } from 'react';
import type { TrashEntry } from '../../lib/backend/types';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { FileIcon, FolderIcon } from '../shared/icons';
import './rows.css';
import { t } from '../../i18n';

export interface TrashRowProps {
  entry: TrashEntry;
  sub: string;
}

export function TrashRow({ entry, sub }: TrashRowProps) {
  const onContextMenu = (e: MouseEvent<HTMLDivElement>): void => {
    e.preventDefault();
    useView.getState().openCtx({ kind: 'trash', id: entry.tid, x: e.clientX, y: e.clientY });
  };
  const putBack = (e: MouseEvent<HTMLButtonElement>): void => {
    e.stopPropagation();
    void useLibrary.getState().restore(entry.tid);
  };

  return (
    <div role="option" aria-selected={false} data-name={entry.name} className="lib-row lib-row--trash" onContextMenu={onContextMenu}>
      {entry.kind === 'folder' ? <FolderIcon className="lib-row__folder-icon" /> : <FileIcon className="lib-row__file-icon" />}
      <div className="lib-row__body lib-row__body--tight">
        <span className="lib-row__name">{entry.name}</span>
        <span className="lib-row__sub">{sub}</span>
      </div>
      <button type="button" className="pill" onClick={putBack}>{t('Put Back')}</button>
    </div>
  );
}

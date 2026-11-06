// Document title bar: back/forward, centred title button, view/export/search/
// preview buttons. Absolutely positioned over the pane like the prototype.

import { useRef } from 'react';
import { useEditor } from '../../stores/editor';
import { useView } from '../../stores/view';
import { IconButton } from '../shared/IconButton';
import { ExportMenu } from './ExportMenu';
import { ChevronDown, ChevronLeft, ChevronRight, DocIcon, PlayIcon, SearchIcon } from './icons';
import { TitlePopover } from './TitlePopover';
import { useActiveDoc } from './useActiveDoc';
import { ViewMenu } from './ViewMenu';

export const HEADER_HEIGHT = 56;

function HistoryButtons() {
  const canBack = useEditor((s) => s.hist.length > 0);
  const canForward = useEditor((s) => s.fwd.length > 0);
  const back = useEditor((s) => s.back);
  const forward = useEditor((s) => s.forward);
  return (
    <div className="doc-header__nav">
      <IconButton className="doc-btn" label="Back" title="Back  ⌘[" disabled={!canBack} onClick={() => void back()}>
        <ChevronLeft />
      </IconButton>
      <IconButton className="doc-btn" label="Forward" title="Forward  ⌘]" disabled={!canForward} onClick={() => void forward()}>
        <ChevronRight />
      </IconButton>
    </div>
  );
}

function TitleButton() {
  const { id, title, dirty } = useActiveDoc();
  const pop = useView((s) => s.pop);
  const openPop = useView((s) => s.openPop);
  const closePop = useView((s) => s.closePop);
  const anchor = useRef<HTMLButtonElement | null>(null);
  if (id === null) return <div className="doc-header__title doc-header__title--empty" />;
  const open = pop === 'title';
  return (
    <div className="doc-header__title">
      <button
        ref={anchor}
        type="button"
        className={open ? 'title-btn title-btn--open' : 'title-btn'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (open ? closePop() : openPop('title'))}
      >
        <DocIcon />
        <span className="title-btn__name">{title}</span>
        {dirty && <span className="title-btn__dirty" title="Edited" aria-label="Edited" />}
        <ChevronDown />
      </button>
      <TitlePopover anchorRef={anchor} />
    </div>
  );
}

export function DocHeader() {
  const lights = useView((s) => !s.sidebar && !s.list);
  const preview = useView((s) => s.preview);
  const toggle = useView((s) => s.toggle);
  const openPop = useView((s) => s.openPop);
  const className = lights ? 'doc-header doc-header--lights' : 'doc-header';
  return (
    <header className={className} data-testid="doc-header" data-tauri-drag-region style={{ height: HEADER_HEIGHT }}>
      <HistoryButtons />
      <TitleButton />
      <div className="doc-header__actions">
        <ViewMenu />
        <ExportMenu />
        <IconButton className="doc-btn" label="Search" title="Search  ⌘F" onClick={() => openPop('search')}>
          <SearchIcon />
        </IconButton>
        <IconButton className={preview ? 'doc-btn doc-btn--on' : 'doc-btn'} label="Preview" title="Preview  ⌘R" aria-pressed={preview} onClick={() => toggle('preview')}>
          <PlayIcon />
        </IconButton>
      </div>
    </header>
  );
}

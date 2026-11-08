// Document title bar: back/forward, centred title button, view/export/search/
// preview buttons. Absolutely positioned over the pane like the prototype.

import { useRef } from 'react';
import { stripExt } from '../../lib/text/names';
import { nameOf } from '../../stores/paths';
import { useEditor } from '../../stores/editor';
import { useView } from '../../stores/view';
import { IconButton } from '../shared/IconButton';
import { ShowPanelsButton } from '../shared/ShowPanelsButton';
import { ExportMenu } from './ExportMenu';
import { ChevronDown, ChevronLeft, ChevronRight, DocIcon, PlayIcon, SearchIcon } from './icons';
import { TitlePopover } from './TitlePopover';
import { useActiveDoc } from './useActiveDoc';
import { ViewMenu } from './ViewMenu';
import { wordLabel } from './StatusBar';
import { t } from '../../i18n';
import { useLayoutMode, useStack } from '../shell/stack';
import { BackButton } from '../shell/BackButton';
import { listTitle } from '../library/LibraryToolbar';
import { useLibrary } from '../../stores/library';

export const HEADER_HEIGHT = 56;

const docName = (id: string): string => stripExt(nameOf(id));
/** "Back to Welcome" when there is somewhere to go, plain "Back" otherwise. */
const backLabelFor = (id: string | undefined): string => (id ? t('Back to {name}', { name: docName(id) }) : t('Back'));
const forwardLabelFor = (id: string | undefined): string => (id ? t('Forward to {name}', { name: docName(id) }) : t('Forward'));

/** The phone layout: back to the document's list, as in Notes ("‹ Margin"). */
function StackBackButton() {
  const root = useLibrary((s) => s.root);
  const cwd = useLibrary((s) => s.cwd);
  return (
    <div className="doc-header__nav">
      <BackButton to={listTitle(root, cwd)} onPress={() => useStack.getState().show('list')} />
    </div>
  );
}

function HistoryButtons() {
  const isStack = useLayoutMode() === 'stack';
  const backTo = useEditor((s) => s.hist[s.hist.length - 1]);
  const forwardTo = useEditor((s) => s.fwd[0]);
  const back = useEditor((s) => s.back);
  const forward = useEditor((s) => s.forward);
  const backLabel = backLabelFor(backTo);
  const forwardLabel = forwardLabelFor(forwardTo);
  if (isStack) return <StackBackButton />;
  return (
    <div className="doc-header__nav">
      <ShowPanelsButton className="doc-btn" />
      <IconButton className="doc-btn" label={backLabel} title={`${backLabel}  ⌘[`} disabled={!backTo} onClick={() => void back()}>
        <ChevronLeft />
      </IconButton>
      <IconButton className="doc-btn" label={forwardLabel} title={`${forwardLabel}  ⌘]`} disabled={!forwardTo} onClick={() => void forward()}>
        <ChevronRight />
      </IconButton>
    </div>
  );
}

function TitleButton() {
  const { id, title, dirty, words } = useActiveDoc();
  const isStack = useLayoutMode() === 'stack';
  const goal = useLibrary((s) => (id === null ? 0 : s.goals[id] ?? 0));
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
        {isStack ? (
          // The phone: the title, and the word count beneath it as a navigation subtitle (iOS 26).
          <>
            <span className="title-btn__line">
              <span className="title-btn__name">{title}</span>
              {dirty && <span className="title-btn__dirty" title={t('Edited')} aria-label={t('Edited')} />}
              <ChevronDown />
            </span>
            <span className="title-btn__sub">{wordLabel(words, goal)}</span>
          </>
        ) : (
          <>
            <DocIcon />
            <span className="title-btn__name">{title}</span>
            {dirty && <span className="title-btn__dirty" title={t('Edited')} aria-label={t('Edited')} />}
            <ChevronDown />
          </>
        )}
      </button>
      <TitlePopover anchorRef={anchor} />
    </div>
  );
}

export function DocHeader() {
  const isStack = useLayoutMode() === 'stack';
  const preview = useView((s) => s.preview);
  const toggle = useView((s) => s.toggle);
  const openPop = useView((s) => s.openPop);
  // Room for the window buttons comes from AppShell (--controls-inset) when this pane is leftmost.
  return (
    <header className="doc-header" data-testid="doc-header" data-tauri-drag-region style={{ height: HEADER_HEIGHT }}>
      <HistoryButtons />
      <TitleButton />
      <div className="doc-header__actions">
        {/* The phone layout keeps these in its bottom toolbar (PhoneToolbar). */}
        {!isStack && (
          <>
            <ViewMenu />
            <ExportMenu />
            <IconButton className="doc-btn" label={t('Search')} title={`${t('Search')}  ⌘F`} onClick={() => openPop('search')}>
              <SearchIcon />
            </IconButton>
          </>
        )}
        <IconButton className={preview ? 'doc-btn doc-btn--on' : 'doc-btn'} label={t('Preview')} title={`${t('Preview')}  ⌘R`} aria-pressed={preview} onClick={() => toggle('preview')}>
          <PlayIcon />
        </IconButton>
      </div>
    </header>
  );
}

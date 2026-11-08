// The main pane: header, tabs, editor and/or preview, status bar.

import { useView } from '../../stores/view';
import { Inspector } from '../inspector/Inspector';
import { Preview } from '../preview/Preview';
import { SearchPopover } from '../search/SearchPopover';
import { DocHeader } from './DocHeader';
import { EditorPane } from './EditorPane';
import { PhoneToolbar } from './PhoneToolbar';
import { KeyboardBar } from './KeyboardBar';
import { useKeyboard } from '../shell/keyboard';
import { StatusBar } from './StatusBar';
import { useLayoutMode } from '../shell/stack';
import { useScrolledWithin } from '../shell/useScrolled';
import { Tabs } from './Tabs';
import './document.css';

export function DocumentPane() {
  const preview = useView((s) => s.preview);
  const isStack = useLayoutMode() === 'stack';
  const keyboardOpen = useKeyboard((s) => s.open);
  // A phone is too narrow to write and read side by side: the preview fills the screen.
  const split = useView((s) => s.layout === 'split') && !isStack;
  const zen = useView((s) => s.zen);
  const inspector = useView((s) => s.inspector);
  const showEditor = !preview || split;
  // The scroll edge effect under the floating bar appears once text has gone beneath it (iOS).
  const edge = useScrolledWithin();
  return (
    <div className={zen ? 'doc-pane doc-pane--zen' : 'doc-pane'} data-testid="document-pane"
      data-scrolled={edge.scrolled || undefined} onScrollCapture={edge.onScrollCapture}>
      {!zen && <DocHeader />}
      {!zen && !isStack && <Tabs />}
      <div className={preview && split ? 'doc-pane__body doc-pane__body--split' : 'doc-pane__body'}>
        {showEditor && <EditorPane />}
        {preview && split && <div className="doc-pane__divider" />}
        {preview && <Preview />}
        {showEditor && !zen && inspector && <Inspector tab={inspector} />}
      </div>
      {!zen && !(preview && !split) && (isStack ? (keyboardOpen ? <KeyboardBar /> : <PhoneToolbar />) : <StatusBar />)}
      <SearchPopover />
    </div>
  );
}

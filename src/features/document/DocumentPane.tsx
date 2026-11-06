// The main pane: header, tabs, editor and/or preview, status bar.

import { useView } from '../../stores/view';
import { Preview } from '../preview/Preview';
import { SearchPopover } from '../search/SearchPopover';
import { DocHeader } from './DocHeader';
import { EditorPane } from './EditorPane';
import { StatusBar } from './StatusBar';
import { Tabs } from './Tabs';
import './document.css';

export function DocumentPane() {
  const preview = useView((s) => s.preview);
  const split = useView((s) => s.layout === 'split');
  const showEditor = !preview || split;
  return (
    <div className="doc-pane" data-testid="document-pane">
      <DocHeader />
      <Tabs />
      <div className={preview && split ? 'doc-pane__body doc-pane__body--split' : 'doc-pane__body'}>
        {showEditor && <EditorPane />}
        {preview && split && <div className="doc-pane__divider" />}
        {preview && <Preview />}
      </div>
      {!(preview && !split) && <StatusBar />}
      <SearchPopover />
    </div>
  );
}

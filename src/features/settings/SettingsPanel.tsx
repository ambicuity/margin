/** ⌘, Settings: centred glass dialog ported from the prototype prefs sheet. */
import { useRef, type KeyboardEvent } from 'react';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { Segmented } from '../shared/Segmented';
import { Toggle } from '../shared/Toggle';
import { changeLibraryRoot, restoreSampleDocuments } from './libraryRoot';
import { SEG_GROUPS, segPatch, segValue, TOGGLES } from './settingsOptions';
import './settings.css';
import { useDialogFocus } from '../shared/useDialogFocus';
import { StyleWordsRow } from './StyleWordsRow';

function SegmentRows() {
  const settings = useSettings();
  return (
    <>
      {SEG_GROUPS.map((g) => (
        <div key={g.key} className="prefs__row">
          <span className="prefs__label">{g.label}</span>
          <Segmented label={g.label} value={segValue(settings, g.key)} options={g.options}
            onChange={(v) => settings.set(segPatch(g.key, v))} />
        </div>
      ))}
    </>
  );
}

function ToggleRows() {
  const settings = useSettings();
  return (
    <>
      {TOGGLES.map((t) => (
        <div key={t.label} className="prefs__row prefs__row--toggle">
          <div className="prefs__text">
            <span>{t.label}</span>
            <span className="prefs__sub">{t.sub}</span>
          </div>
          <Toggle label={t.label} on={t.get(settings)} onChange={() => settings.set(t.patch(settings))} />
        </div>
      ))}
    </>
  );
}

function FontSizeRow() {
  const fontSize = useSettings((s) => s.fontSize);
  const bump = useSettings((s) => s.bump);
  return (
    <div className="prefs__row">
      <span className="prefs__label">Text size</span>
      <div className="prefs__size">
        <button type="button" className="prefs__pill prefs__pill--square" aria-label="Smaller text" onClick={() => bump(-1)}>−</button>
        <span className="prefs__size-value">{fontSize} px</span>
        <button type="button" className="prefs__pill prefs__pill--square" aria-label="Bigger text" onClick={() => bump(1)}>+</button>
      </div>
    </div>
  );
}

function LibraryRow() {
  const root = useLibrary((s) => s.root);
  return (
    <div className="prefs__row">
      <div className="prefs__text">
        <span>Library folder</span>
        <span className="prefs__sub prefs__path" title={root}>{root}</span>
      </div>
      <button type="button" className="prefs__pill" onClick={() => void changeLibraryRoot()}>Change…</button>
    </div>
  );
}

export function SettingsPanel() {
  const open = useView((s) => s.pop === 'prefs');
  const closePop = useView((s) => s.closePop);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, open);
  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    closePop();
  };
  const restore = () => {
    closePop();
    void restoreSampleDocuments();
  };

  return (
    <div className="prefs-backdrop" onMouseDown={closePop}>
      <div ref={dialogRef} className="prefs" role="dialog" aria-modal="true" aria-label="Settings" tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <div className="prefs__head">
          <button type="button" className="prefs__close" aria-label="Close" title="Close" onClick={closePop} />
          Settings
        </div>
        <div className="prefs__body">
          <SegmentRows />
          <FontSizeRow />
          <ToggleRows />
          <StyleWordsRow />
          <LibraryRow />
          <div className="prefs__foot">
            <span className="prefs__sub">Settings are saved on this Mac.</span>
            <button type="button" className="prefs__pill prefs__pill--danger" onClick={restore}>Restore Sample Documents</button>
          </div>
        </div>
      </div>
    </div>
  );
}

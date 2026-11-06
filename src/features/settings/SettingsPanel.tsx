/** ⌘, Settings: a sheet grouped like macOS System Settings (docs/design/components.md#sheet). */
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { Segmented } from '../shared/Segmented';
import { Toggle } from '../shared/Toggle';
import { changeLibraryRoot, restoreSampleDocuments } from './libraryRoot';
import { SEG_GROUPS, segPatch, segValue, TOGGLES, type SettingsSection } from './settingsOptions';
import './settings.css';
import { useDialogFocus } from '../shared/useDialogFocus';
import { StyleWordsRow } from './StyleWordsRow';

function Section({ id, title, children }: { id: SettingsSection; title: string; children: ReactNode }) {
  const headingId = `prefs-section-${id}`;
  return (
    <section className="prefs__section" aria-labelledby={headingId}>
      <h2 id={headingId} className="prefs__section-title">{title}</h2>
      <div className="prefs__group">{children}</div>
    </section>
  );
}

function SegmentRows({ section }: { section: SettingsSection }) {
  const settings = useSettings();
  return (
    <>
      {SEG_GROUPS.filter((g) => g.section === section).map((g) => (
        <div key={g.key} className="prefs__row">
          <span className="prefs__label">{g.label}</span>
          <Segmented label={g.label} value={segValue(settings, g.key)} options={g.options}
            onChange={(v) => settings.set(segPatch(g.key, v))} />
        </div>
      ))}
    </>
  );
}

function ToggleRows({ section }: { section: SettingsSection }) {
  const settings = useSettings();
  return (
    <>
      {TOGGLES.filter((t) => t.section === section).map((t) => (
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

function LibraryRows({ onRestore }: { onRestore: () => void }) {
  const root = useLibrary((s) => s.root);
  return (
    <>
      <div className="prefs__row">
        <div className="prefs__text">
          <span>Library folder</span>
          <span className="prefs__sub prefs__path" title={root}>{root}</span>
        </div>
        <button type="button" className="prefs__pill" onClick={() => void changeLibraryRoot()}>Change…</button>
      </div>
      <SegmentRows section="library" />
      <div className="prefs__row">
        <div className="prefs__text">
          <span>Sample documents</span>
          <span className="prefs__sub">Puts the welcome documents back. Your own files are not touched.</span>
        </div>
        <button type="button" className="prefs__pill" onClick={onRestore}>Restore</button>
      </div>
    </>
  );
}

/** Esc and ⌘. both dismiss a macOS sheet. */
const isDismissKey = (e: KeyboardEvent): boolean => e.key === 'Escape' || (e.key === '.' && e.metaKey);

export function SettingsPanel() {
  const open = useView((s) => s.pop === 'prefs');
  const closePop = useView((s) => s.closePop);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, open);
  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!isDismissKey(e)) return;
    e.preventDefault();
    e.stopPropagation();
    closePop();
  };
  const restore = () => {
    closePop();
    void restoreSampleDocuments();
  };

  return (
    <div className="prefs-backdrop" onMouseDown={closePop}>
      <div ref={dialogRef} className="prefs" role="dialog" aria-modal="true" aria-labelledby="prefs-title" tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <header className="prefs__head">
          <h1 id="prefs-title" className="prefs__title">Settings</h1>
          <button type="button" className="prefs__done" onClick={closePop}>Done</button>
        </header>
        <div className="prefs__body">
          <Section id="appearance" title="Appearance">
            <SegmentRows section="appearance" />
            <FontSizeRow />
          </Section>
          <Section id="writing" title="Writing">
            <ToggleRows section="writing" />
            <StyleWordsRow />
          </Section>
          <Section id="library" title="Library">
            <LibraryRows onRestore={restore} />
          </Section>
          <p className="prefs__note">Settings are saved on this Mac.</p>
        </div>
      </div>
    </div>
  );
}

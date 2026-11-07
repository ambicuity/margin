/** The Settings sections, shared by the Settings window and the in-window sheet. */
import type { ReactNode } from 'react';
import { useSettings } from '../../stores/settings';
import { Segmented } from '../shared/Segmented';
import { Toggle } from '../shared/Toggle';
import { SEG_GROUPS, segPatch, segValue, TOGGLES, type SegGroup, type SettingsSection } from './settingsOptions';
import { customName } from '../../lib/export/customTemplate';
import { AiSettingsRows } from './AiSettingsRows';
import { InterfaceLanguageRow } from './InterfaceLanguageRow';
import { AutomationRow } from './AutomationRow';
import { StyleWordsRow } from './StyleWordsRow';
import './settings.css';

function Section({ id, title, children }: { id: SettingsSection; title: string; children: ReactNode }) {
  const headingId = `prefs-section-${id}`;
  return (
    <section className="prefs__section" aria-labelledby={headingId}>
      <h2 id={headingId} className="prefs__section-title">{title}</h2>
      <div className="prefs__group">{children}</div>
    </section>
  );
}

/** A custom template (chosen from the preview bar) shows as a fourth option while selected. */
function withCustomTemplate(group: SegGroup, template: string): SegGroup['options'] {
  const name = customName(template);
  return group.key === 'template' && name !== null ? [...group.options, { value: template, label: name }] : group.options;
}

function SegmentRows({ section }: { section: SettingsSection }) {
  const settings = useSettings();
  return (
    <>
      {SEG_GROUPS.filter((g) => g.section === section).map((g) => (
        <div key={g.key} className="prefs__row">
          <span className="prefs__label">{g.label}</span>
          <Segmented label={g.label} value={segValue(settings, g.key)} options={withCustomTemplate(g, settings.template)}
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

/** Library actions differ by window: the sheet acts directly, the Settings window asks the main window. */
export interface LibraryControls {
  root: string;
  onChangeRoot(): void;
  onRestore(): void;
}

function LibraryRows({ root, onChangeRoot, onRestore }: LibraryControls) {
  return (
    <>
      <div className="prefs__row">
        <div className="prefs__text">
          <span>Library folder</span>
          <span className="prefs__sub prefs__path" title={root}>{root}</span>
        </div>
        <button type="button" className="prefs__pill" onClick={onChangeRoot}>Change…</button>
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

export function SettingsSections({ library }: { library: LibraryControls }) {
  return (
    <>
      <Section id="appearance" title="Appearance">
        <InterfaceLanguageRow />
        <SegmentRows section="appearance" />
        <FontSizeRow />
      </Section>
      <Section id="writing" title="Writing">
        <SegmentRows section="writing" />
        <ToggleRows section="writing" />
        <StyleWordsRow />
      </Section>
      <Section id="pdf" title="PDF">
        <ToggleRows section="pdf" />
      </Section>
      <Section id="library" title="Library">
        <LibraryRows {...library} />
      </Section>
      <Section id="ai" title="AI">
        <AiSettingsRows />
      </Section>
      <Section id="automation" title="Automation">
        <AutomationRow />
      </Section>
      <p className="prefs__note">Settings are saved on this Mac.</p>
    </>
  );
}

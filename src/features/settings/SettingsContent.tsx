/** The Settings sections, shared by the Settings window and the in-window sheet. */
import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { platform } from '../../platform';
import { useSettings } from '../../stores/settings';
import { Segmented } from '../shared/Segmented';
import { Toggle } from '../shared/Toggle';
import { SEG_GROUPS, segPatch, segValue, TOGGLES, type SegGroup, type SettingsSection } from './settingsOptions';
import { customName } from '../../lib/export/customTemplate';
import { AiSettingsRows } from './AiSettingsRows';
import { InterfaceLanguageRow } from './InterfaceLanguageRow';
import { AutomationRow } from './AutomationRow';
import { StyleWordsRow } from './StyleWordsRow';
import { SnippetsRows } from './SnippetsRows';
import { LockRow } from './LockRow';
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
      {TOGGLES.filter((toggle) => toggle.section === section).map((toggle) => (
        <div key={toggle.label} className="prefs__row prefs__row--toggle">
          <div className="prefs__text">
            <span>{toggle.label}</span>
            <span className="prefs__sub">{toggle.sub}</span>
          </div>
          <Toggle label={toggle.label} on={toggle.get(settings)} onChange={() => settings.set(toggle.patch(settings))} />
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
      <span className="prefs__label">{t('Text size')}</span>
      <div className="prefs__size">
        <button type="button" className="prefs__pill prefs__pill--square" aria-label={t('Smaller text')} onClick={() => bump(-1)}>−</button>
        <span className="prefs__size-value">{t('{size} px', { size: fontSize })}</span>
        <button type="button" className="prefs__pill prefs__pill--square" aria-label={t('Bigger text')} onClick={() => bump(1)}>+</button>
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
          <span>{t('Library folder')}</span>
          <span className="prefs__sub prefs__path" title={root}>{root}</span>
        </div>
        <button type="button" className="prefs__pill" onClick={onChangeRoot}>{t('Change…')}</button>
      </div>
      <SegmentRows section="library" />
      <div className="prefs__row">
        <div className="prefs__text">
          <span>{t('Sample documents')}</span>
          <span className="prefs__sub">{t('Puts the welcome documents back. Your own files are not touched.')}</span>
        </div>
        <button type="button" className="prefs__pill" onClick={onRestore}>{t('Restore')}</button>
      </div>
    </>
  );
}

export function SettingsSections({ library }: { library: LibraryControls }) {
  return (
    <>
      <Section id="appearance" title={t('Appearance')}>
        <InterfaceLanguageRow />
        <SegmentRows section="appearance" />
        <FontSizeRow />
      </Section>
      <Section id="writing" title={t('Writing')}>
        <SegmentRows section="writing" />
        <ToggleRows section="writing" />
        <StyleWordsRow />
      </Section>
      <Section id="snippets" title={t('Snippets')}>
        <SnippetsRows />
      </Section>
      <Section id="pdf" title={t('PDF')}>
        <ToggleRows section="pdf" />
      </Section>
      <Section id="library" title={t('Library')}>
        <LibraryRows {...library} />
      </Section>
      <Section id="ai" title={t('AI')}>
        <AiSettingsRows />
      </Section>
      <Section id="privacy" title={t('Privacy')}>
        <LockRow />
      </Section>
      <Section id="automation" title={t('Automation')}>
        <AutomationRow />
      </Section>
      <p className="prefs__note">{platform() === 'ios' ? t('Settings are saved on this device.') : t('Settings are saved on this Mac.')}</p>
    </>
  );
}

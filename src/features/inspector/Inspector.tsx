/** Right edge of the document: the open document's Outline or Statistics
 *  (View ▸ Outline ⌘3, View ▸ Statistics ⌘4). */
import { useView, type InspectorTab } from '../../stores/view';
import { Segmented } from '../shared/Segmented';
import { OutlinePanel } from './OutlinePanel';
import { StatsPanel } from './StatsPanel';
import './inspector.css';
import { t } from '../../i18n';

const TABS: { value: InspectorTab; label: string }[] = [
  { value: 'outline', label: t('Outline') },
  { value: 'statistics', label: t('Statistics') },
];

export function Inspector({ tab }: { tab: InspectorTab }) {
  const set = useView((s) => s.set);
  return (
    <aside className="inspector" aria-label={t('Inspector')} data-testid="inspector">
      <div className="inspector__head">
        <Segmented<InspectorTab> label={t('Inspector')} value={tab} options={TABS} onChange={(value) => set({ inspector: value })} />
      </div>
      <div className="inspector__body">{tab === 'outline' ? <OutlinePanel /> : <StatsPanel />}</div>
    </aside>
  );
}

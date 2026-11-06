// Bottom status bar: palette hint, active modes, word count / goal progress.

import { charCount, readingMinutes } from '../../lib/text/words';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { GoalRing } from './GoalRing';
import { useActiveDoc } from './useActiveDoc';
import { activeModes } from '../modes/modes';

export const STATUS_HEIGHT = 30;

export function wordLabel(words: number, goal: number): string {
  if (goal > 0) {
    const progress = Math.min(1, words / goal);
    return `${words} of ${goal} words · ${Math.round(progress * 100)}%`;
  }
  return `${words} words · ${readingMinutes(words)} min read`;
}

/** e.g. "Focus · Syntax · Style check" for the groups that are on. */
export function modeLabel(groups: { label: string; isOn: boolean }[]): string {
  return groups.filter((g) => g.isOn).map((g) => g.label).join(' · ');
}

function useModeLabel(): string {
  const settings = useSettings();
  const modes = activeModes(settings);
  return modeLabel([
    { label: `Focus: ${modes.focus}`, isOn: modes.focus !== 'off' },
    { label: 'Syntax', isOn: modes.syntax.length > 0 },
    { label: 'Style check', isOn: modes.style.length > 0 },
    { label: 'Authors hidden', isOn: modes.hiddenAuthors.length > 0 },
  ]);
}

export function StatusBar() {
  const { id, text, words } = useActiveDoc();
  const goal = useLibrary((s) => (id === null ? 0 : s.goals[id] ?? 0));
  const openPop = useView((s) => s.openPop);
  const modes = useModeLabel();
  const progress = goal > 0 ? Math.min(1, words / goal) : 0;
  return (
    <div className="status-bar" style={{ height: STATUS_HEIGHT }}>
      <span className="status-bar__left">
        <button type="button" className="status-bar__btn status-bar__hint" onClick={() => openPop('palette')}>⇧⌘P Commands</button>
        <span className="status-bar__modes">{modes}</span>
      </span>
      {id !== null && (
        <button type="button" className="status-bar__btn status-bar__words" title={`Set a word goal · ${charCount(text)} characters`}
          aria-label={`${wordLabel(words, goal)}. Set a word goal`} onClick={() => openPop('title')}>
          {goal > 0 && <GoalRing progress={progress} />}
          <span>{wordLabel(words, goal)}</span>
        </button>
      )}
    </div>
  );
}

// The phone layout's bottom toolbar (Apple HIG: secondary actions within thumb
// reach, the navigation bar keeps only back, title and Preview). It takes the
// place of the Mac's status bar: view options, share, search, the word count
// and every other command.

import { tn, t } from '../../i18n';
import { charCount } from '../../lib/text/words';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { IconButton } from '../shared/IconButton';
import { MoreIcon } from '../shared/icons';
import { ExportMenu } from './ExportMenu';
import { GoalRing } from './GoalRing';
import { SearchIcon } from './icons';
import { wordLabel } from './StatusBar';
import { useActiveDoc } from './useActiveDoc';
import { ViewMenu } from './ViewMenu';

export function PhoneToolbar() {
  const { id, text, words } = useActiveDoc();
  const goal = useLibrary((s) => (id === null ? 0 : s.goals[id] ?? 0));
  const openPop = useView((s) => s.openPop);
  return (
    <div className="phone-toolbar" role="toolbar" aria-label={t('Document')}>
      <ViewMenu />
      <ExportMenu />
      <IconButton className="doc-btn" label={t('Search')} onClick={() => openPop('search')}>
        <SearchIcon />
      </IconButton>
      <span className="phone-toolbar__spacer" />
      {id !== null && (
        <button type="button" className="phone-toolbar__words" title={tn('Set a word goal · {n} character', 'Set a word goal · {n} characters', charCount(text))}
          aria-label={t('{count}. Set a word goal', { count: wordLabel(words, goal) })} onClick={() => openPop('title')}>
          {goal > 0 && <GoalRing progress={Math.min(1, words / goal)} />}
          <span>{wordLabel(words, goal)}</span>
        </button>
      )}
      <IconButton className="doc-btn" label={t('Commands')} onClick={() => openPop('palette')}>
        <MoreIcon />
      </IconButton>
    </div>
  );
}

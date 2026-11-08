// The phone layout's bottom toolbar (Apple HIG, iOS 26): floating Liquid Glass
// at the bottom, within thumb reach — one section for the document's view,
// share and search, and More (every other command) beside it. The navigation
// bar keeps back, the title (with the word count beneath) and Preview.
// Styles: features/shell/phone.css.

import { t } from '../../i18n';
import { useView } from '../../stores/view';
import { IconButton } from '../shared/IconButton';
import { MoreIcon } from '../shared/icons';
import { ExportMenu } from './ExportMenu';
import { SearchIcon } from './icons';
import { ViewMenu } from './ViewMenu';

export function PhoneToolbar() {
  const openPop = useView((s) => s.openPop);
  return (
    <div className="phone-toolbar" role="toolbar" aria-label={t('Document')}>
      <div className="phone-toolbar__group">
        <ViewMenu />
        <ExportMenu />
        <IconButton className="doc-btn" label={t('Search')} onClick={() => openPop('search')}>
          <SearchIcon />
        </IconButton>
      </div>
      <IconButton className="doc-btn phone-toolbar__more" label={t('Commands')} onClick={() => openPop('palette')}>
        <MoreIcon />
      </IconButton>
    </div>
  );
}

// Brings hidden panels back from the document header: the sidebar's own Hide
// button disappears with it, so without this only ⌘1 / ⌘2 (which nothing on
// screen mentions) could reopen them. It sits in the document header, like
// Safari's sidebar button, because the library header has no room left beside
// the window buttons. Not shown in Zen, which is meant to be only the text.

import { t } from '../../i18n';
import { useView } from '../../stores/view';
import { IconButton } from './IconButton';
import { SidebarIcon } from './icons';

export function ShowPanelsButton({ className }: { className: string }) {
  const sidebar = useView((s) => s.sidebar);
  const list = useView((s) => s.list);
  const zen = useView((s) => s.zen);
  if (zen || (sidebar && list)) return null;
  const label = sidebar ? t('Show library') : t('Show sidebar');
  const shortcut = sidebar ? '⌘2' : '⌘1';
  // With both hidden, both come back: the sidebar alone would leave the list out of reach again.
  const show = (): void => useView.getState().set(list ? { sidebar: true } : { sidebar: true, list: true });
  return (
    <IconButton className={className} label={label} title={`${label}  ${shortcut}`} onClick={show}>
      <SidebarIcon />
    </IconButton>
  );
}

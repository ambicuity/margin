// Left panel: Locations, Favorites (a drop target), Smart Folders and
// Hashtags, laid out as in the prototype. Every row is a focusable button.

import { useMemo, type MouseEvent } from 'react';
import type { Node } from '../../lib/backend/types';
import { useDropTarget } from '../../hooks/useDragMove';
import { useEditor } from '../../stores/editor';
import { pathOf, tagCounts, useLibrary } from '../../stores/library';
import { smartCwd } from '../../stores/smartFolders';
import { useView } from '../../stores/view';
import { useTextIndex } from '../library/textIndex';
import { IconButton } from '../shared/IconButton';
import { ClockIcon, GearIcon, SidebarIcon, SmartFolderIcon, TrashIcon } from '../shared/icons';
import { openSettings } from '../settings/windowBridge';
import { FavoriteRow } from './FavoriteRow';
import { LocationRow, type LocationKind } from './LocationRow';
import { favoriteAll, trashAll } from './sidebarActions';
import { SideRow } from './SideRow';
import { useLayoutMode } from '../shell/stack';
import { TagRow } from './TagRow';
import './sidebar.css';
import { t } from '../../i18n';
import { useScrolled } from '../shell/useScrolled';
import { can } from '../../platform';

const CONVENTIONAL: Record<string, LocationKind> = { Documents: 'documents', Desktop: 'desktop' };

interface Location {
  id: string;
  name: string;
  kind: LocationKind;
}

function locationsOf(root: string, nodes: Node[]): Location[] {
  const rootRow: Location = { id: '', name: pathOf({ root }, ''), kind: 'root' };
  const conventional = nodes
    .filter((n) => n.kind === 'folder' && n.parent === '' && n.name in CONVENTIONAL)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((n): Location => ({ id: n.id, name: n.name, kind: CONVENTIONAL[n.name] ?? 'documents' }));
  return [rootRow, ...conventional];
}

function SectionTitle({ children }: { children: string }) {
  return <div className="side__title">{children}</div>;
}

function FavoritesSection({ cwd, activeId }: { cwd: string; activeId: string | null }) {
  const favorites = useLibrary((s) => s.favorites);
  const nodes = useLibrary((s) => s.nodes);
  const drop = useDropTarget(favoriteAll);
  const rows = favorites.map((id) => nodes.find((n) => n.id === id)).filter((n): n is Node => !!n);
  return (
    <div
      role="group"
      aria-label={t('Favorites')}
      className={drop.isOver ? 'side__favs side__favs--over' : 'side__favs'}
      onDragOver={drop.onDragOver}
      onDragLeave={drop.onDragLeave}
      onDrop={drop.onDrop}
    >
      <SectionTitle>{t('Favorites')}</SectionTitle>
      <div className="side__group">
        {rows.map((n) => (
          <FavoriteRow key={n.id} node={n} active={n.kind === 'file' ? n.id === activeId : n.id === cwd} />
        ))}
        {rows.length === 0 && <div className="side__hint">{t('Drag folders and files here for quick access')}</div>}
      </div>
    </div>
  );
}

function SavedSearchRow({ name, active }: { name: string; active: boolean }) {
  const onContextMenu = (e: MouseEvent<HTMLButtonElement>): void => {
    e.preventDefault();
    useView.getState().openCtx({ kind: 'smart', id: name, x: e.clientX, y: e.clientY });
  };
  return (
    <SideRow name={name} icon={<SmartFolderIcon />} active={active}
      onSelect={() => useLibrary.getState().setCwd(smartCwd(name))} onContextMenu={onContextMenu} />
  );
}

function SmartFolders({ cwd }: { cwd: string }) {
  const setCwd = useLibrary((s) => s.setCwd);
  const trashCount = useLibrary((s) => s.trash.length);
  const saved = useLibrary((s) => s.smartFolders);
  const drop = useDropTarget((ids) => void trashAll(ids));
  return (
    <div role="group" aria-label={t('Smart Folders')}>
      <SectionTitle>{t('Smart Folders')}</SectionTitle>
      <div className="side__group">
      <SideRow name={t('Recents')} icon={<ClockIcon />} iconTone="recents" active={cwd === 'recents'} onSelect={() => setCwd('recents')} />
      <SideRow
        name={t('Trash')}
        icon={<TrashIcon />}
        count={trashCount}
        active={cwd === 'trash'}
        isOver={drop.isOver}
        onSelect={() => setCwd('trash')}
        onDragOver={drop.onDragOver}
        onDragLeave={drop.onDragLeave}
        onDrop={drop.onDrop}
      />
      {saved.map((f) => <SavedSearchRow key={f.name} name={f.name} active={cwd === smartCwd(f.name)} />)}
      </div>
    </div>
  );
}

function Hashtags({ cwd }: { cwd: string }) {
  const nodes = useLibrary((s) => s.nodes);
  const tagsMeta = useLibrary((s) => s.tagsMeta);
  const texts = useTextIndex((s) => s.texts);
  const tags = useMemo(() => [...tagCounts({ nodes, tagsMeta }, texts)], [nodes, tagsMeta, texts]);
  return (
    <div role="group" aria-label={t('Hashtags')}>
      <SectionTitle>{t('Hashtags')}</SectionTitle>
      <div className="side__group">
        {tags.map(([tag, count]) => (
          <TagRow key={tag} tag={tag} count={count} active={cwd === `tag:${tag}`} />
        ))}
        {tags.length === 0 && <div className="side__hint">{t('Write #tags to group files')}</div>}
      </div>
    </div>
  );
}

export function Sidebar() {
  const root = useLibrary((s) => s.root);
  const nodes = useLibrary((s) => s.nodes);
  const cwd = useLibrary((s) => s.cwd);
  const activeId = useEditor((s) => s.activeId);
  const toggle = useView((s) => s.toggle);
  const isStack = useLayoutMode() === 'stack';
  const locations = useMemo(() => locationsOf(root, nodes), [root, nodes]);
  const nav = useScrolled();

  return (
    <nav className="side" aria-label={t('Sidebar')} data-scrolled={(isStack && nav.scrolled) || undefined}>
      <div className="side__top">
        {isStack ? (
          // The phone layout: the first screen. The bar holds Settings, and the title in small
          // type once the large title (below, in the content) has scrolled away — iOS navigation.
          <>
            <span className="nav-inline-title" aria-hidden="true">Margin</span>
            <IconButton className="side__settings" label={t('Settings')} onClick={openSettings}>
              <GearIcon />
            </IconButton>
          </>
        ) : can('windowChrome') ? (
          // The Mac: room for the window's traffic lights.
          <span className="side__lights" aria-hidden="true" />
        ) : (
          // iPad: no window buttons there; the sidebar's title, as in Notes and Files.
          <h1 className="side__title-bar">Margin</h1>
        )}
        {/* The phone layout has no sidebar to hide: it is a screen of its own. */}
        {!isStack && (
          <IconButton label={t('Hide sidebar')} title={`${t('Hide sidebar')}  ⌘1`} onClick={() => toggle('sidebar')}>
            <SidebarIcon />
          </IconButton>
        )}
      </div>
      <div className="side__scroll" onScroll={nav.onScroll}>
        {isStack && <h1 className="side__large-title">Margin</h1>}
        <div role="group" aria-label={t('Locations')}>
          <SectionTitle>{t('Locations')}</SectionTitle>
          <div className="side__group">
            {locations.map((l) => (
              <LocationRow key={l.id || 'root'} id={l.id} name={l.name} kind={l.kind} active={cwd === l.id} />
            ))}
          </div>
        </div>
        <FavoritesSection cwd={cwd} activeId={activeId} />
        <SmartFolders cwd={cwd} />
        <Hashtags cwd={cwd} />
      </div>
    </nav>
  );
}

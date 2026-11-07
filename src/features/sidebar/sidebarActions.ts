// Drop handlers shared by sidebar rows. Store actions run one after another
// because each one re-reads the tree before updating state.

import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { tn } from '../../i18n';

export async function moveAll(ids: string[], parent: string): Promise<void> {
  const { moveNode } = useLibrary.getState();
  for (const id of ids) await moveNode(id, parent);
}

export async function trashAll(ids: string[]): Promise<void> {
  const { trashNode } = useLibrary.getState();
  for (const id of ids) await trashNode(id);
  if (ids.length > 1) useView.getState().flash(tn('Moved {n} item to Trash', 'Moved {n} items to Trash', ids.length));
}

export function favoriteAll(ids: string[]): void {
  const { favorites, toggleFav } = useLibrary.getState();
  ids.filter((id) => !favorites.includes(id)).forEach((id) => toggleFav(id));
}

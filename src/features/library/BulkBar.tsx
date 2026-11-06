import { useLibrary } from '../../stores/library';
import { favoriteAll, trashAll } from '../sidebar/sidebarActions';
import './library.css';

/** Floating bar for a multi-selection: Favorite, Trash, Clear. */
export function BulkBar() {
  const selection = useLibrary((s) => s.selection);
  const setSelection = useLibrary((s) => s.setSelection);
  if (selection.length < 2) return null;

  const favorite = (): void => {
    favoriteAll(selection);
    setSelection([]);
  };
  const trash = (): void => {
    setSelection([]);
    void trashAll(selection);
  };

  return (
    <div role="toolbar" aria-label="Selection" className="bulk-bar" onMouseDown={(e) => e.stopPropagation()}>
      <span className="bulk-bar__count">{selection.length} selected</span>
      <button type="button" className="pill" onClick={favorite}>Favorite</button>
      <button type="button" className="pill pill--danger" onClick={trash}>Trash</button>
      <button type="button" className="bulk-bar__clear" aria-label="Clear selection" title="Clear selection" onClick={() => setSelection([])}>×</button>
    </div>
  );
}

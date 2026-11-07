// "Linked from" footer: documents that wikilink to or embed the active one.

import { useMemo } from 'react';
import { stripExt } from '../../lib/text/names';
import { useEditor } from '../../stores/editor';
import { backlinks, useLibrary } from '../../stores/library';
import { nameOf } from '../../stores/paths';
import { useTextIndex } from '../library/textIndex';
import { t } from '../../i18n';

export function Backlinks() {
  const id = useEditor((s) => s.activeId);
  const open = useEditor((s) => s.open);
  const nodes = useLibrary((s) => s.nodes);
  const texts = useTextIndex((s) => s.texts);
  const links = useMemo(() => (id === null ? [] : backlinks({ nodes }, id, texts)), [id, nodes, texts]);
  if (!links.length) return null;
  return (
    <div className="backlinks">
      <div className="backlinks__heading">{t('Linked from')}</div>
      <div className="backlinks__list">
        {links.map((link) => (
          <button key={link} type="button" className="backlinks__pill" onClick={() => void open(link)}>
            {stripExt(nameOf(link))}
          </button>
        ))}
      </div>
    </div>
  );
}

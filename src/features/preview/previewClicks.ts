// Delegated click handling for rendered preview HTML.

import { getBackend } from '../../lib/backend';
import { toggleTaskAt } from '../../lib/markdown/blocks';
import { normalizeText } from '../../lib/markdown/outline';
import { resolveWikilink } from '../../lib/text/wikilinks';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { t } from '../../i18n';

function toggleTask(box: HTMLInputElement): void {
  const pos = Number(box.dataset.pos);
  const editor = useEditor.getState();
  const id = editor.activeId;
  if (id === null || !Number.isInteger(pos)) return;
  editor.setText(id, toggleTaskAt(normalizeText(editor.texts[id] ?? ''), pos));
}

function openWikilink(link: HTMLElement): void {
  const files = useLibrary.getState().nodes.filter((n) => n.kind === 'file');
  const name = link.dataset.name ?? link.textContent ?? '';
  const id = link.dataset.id ?? resolveWikilink(name, files);
  if (id) void useEditor.getState().open(id);
  else useView.getState().flash(t('No document named “{name}”', { name }));
}

function openLink(href: string): void {
  getBackend().openExternal(href).catch((error: unknown) => {
    console.error(`Could not open ${href}`, error);
    useView.getState().flash(t('Couldn’t open the link'));
  });
}

/** Handles checkbox, wikilink, hashtag and external-link clicks; returns true when handled. */
export function handlePreviewClick(target: HTMLElement, preventDefault: () => void): boolean {
  const box = target.closest<HTMLInputElement>('input[type=checkbox][data-pos]');
  if (box) {
    preventDefault();
    toggleTask(box);
    return true;
  }
  const anchor = target.closest<HTMLAnchorElement>('a');
  if (!anchor) return false;
  preventDefault();
  if (anchor.classList.contains('wikilink')) openWikilink(anchor);
  else if (anchor.classList.contains('hashtag')) useLibrary.getState().setCwd(`tag:${anchor.dataset.tag ?? ''}`);
  else if (/^https?:/i.test(anchor.getAttribute('href') ?? '')) openLink(anchor.getAttribute('href') as string);
  return true;
}

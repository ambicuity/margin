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

/** GitHub's heading anchors: lower case, punctuation dropped, each space a dash. */
export function headingSlug(text: string): string {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}

/**
 * A link within the document: a footnote (`#user-content-fn-1`, as the
 * sanitizer prefixes ids) or a heading (`#tables`), matched by its slug.
 */
function jumpTo(anchor: HTMLAnchorElement, hash: string): void {
  const root = anchor.closest('[data-pv-article]') ?? anchor.ownerDocument;
  const id = decodeURIComponent(hash.slice(1));
  const byId = (name: string): Element | null => root.querySelector(`[id="${CSS.escape(name)}"]`);
  const target = byId(id) ?? byId(`user-content-${id}`)
    ?? Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6')).find((h) => headingSlug(h.textContent ?? '') === id.toLowerCase());
  if (target) target.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  else useView.getState().flash(t('Nothing in this document is called “{name}”', { name: id }));
}

const prefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Links the Mac opens elsewhere: the web, Mail, phone. */
const EXTERNAL_RE = /^(?:https?:|mailto:|tel:)/i;

/** Handles checkbox, wikilink, hashtag, in-document and external-link clicks; returns true when handled. */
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
  else {
    const href = anchor.getAttribute('href') ?? '';
    if (href.startsWith('#')) jumpTo(anchor, href);
    else if (EXTERNAL_RE.test(href)) openLink(href);
  }
  return true;
}

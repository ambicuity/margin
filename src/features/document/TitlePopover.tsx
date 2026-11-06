// Rename / tags / where / word goal popover under the title button.

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type RefObject } from 'react';
import { useLibrary } from '../../stores/library';
import { pathOf } from '../../stores/librarySelectors';
import { useView } from '../../stores/view';
import { Popover } from '../shared/Popover';
import { anchorOf } from './anchor';
import { formatTime } from './formatTime';
import { ChevronUpDown, FolderIcon } from './icons';
import { baseNameEnd, normalizeTitle, parseGoal, parseTags } from './titleCommit';
import { useActiveDoc } from './useActiveDoc';
import { WherePicker } from './WherePicker';
import { consumeTitleIntent } from '../palette/intents';

interface Fields {
  name: string;
  tags: string;
  goal: string;
}


function useTitleFields(id: string | null, open: boolean): [Fields, (patch: Partial<Fields>) => void, MutableRefObject<Fields>] {
  const [fields, setFields] = useState<Fields>({ name: '', tags: '', goal: '' });
  const latest = useRef(fields);
  latest.current = fields;
  useEffect(() => {
    if (!open || id === null) return;
    const lib = useLibrary.getState();
    const node = lib.nodes.find((n) => n.id === id);
    const next = {
      name: node?.name ?? '',
      tags: (lib.tagsMeta[id] ?? []).map((t) => `#${t}`).join(' '),
      goal: lib.goals[id] ? String(lib.goals[id]) : '',
    };
    setFields(next);
    latest.current = next;
  }, [open, id]);
  const patch = useCallback((p: Partial<Fields>) => setFields((f) => ({ ...f, ...p })), []);
  return [fields, patch, latest];
}

/** Applies tags and goal first (keyed by the old id), then renames so meta remaps with it. */
function commitFields(id: string, fields: Fields): void {
  const lib = useLibrary.getState();
  const node = lib.nodes.find((n) => n.id === id);
  if (!node) return;
  const tags = parseTags(fields.tags);
  if (tags.join() !== (lib.tagsMeta[id] ?? []).join()) lib.setTags(id, tags);
  const goal = parseGoal(fields.goal);
  if (goal !== (lib.goals[id] ?? 0)) lib.setGoal(id, goal);
  const name = normalizeTitle(fields.name);
  if (name && name.toLowerCase() !== node.name.toLowerCase()) void lib.rename(id, name);
}

function useTitlePopoverState(id: string | null, open: boolean, closePop: () => void) {
  const [fields, patch, latest] = useTitleFields(id, open);
  const [whereOpen, setWhereOpen] = useState(false);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const idRef = useRef(id);
  idRef.current = id;

  const lastCommit = useRef('');
  const commit = useCallback(() => {
    if (idRef.current === null) return;
    const key = JSON.stringify([idRef.current, latest.current]);
    if (key === lastCommit.current) return;
    lastCommit.current = key;
    commitFields(idRef.current, latest.current);
  }, [latest]);

  const selected = useRef(false);
  useEffect(() => {
    if (!open) return undefined;
    const intent = consumeTitleIntent();
    setWhereOpen(intent === 'move');
    selected.current = intent === 'goal' || intent === 'move';
    if (intent === 'goal') requestAnimationFrame(() => document.getElementById('title-pop-goal')?.focus());
    return () => commit();
  }, [open, commit]);

  useEffect(() => {
    const el = nameRef.current;
    if (!open || selected.current || !el || !fields.name) return;
    selected.current = true;
    el.focus();
    el.setSelectionRange(0, baseNameEnd(el.value));
  }, [open, fields.name]);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    closePop();
  };

  return { fields, patch, commit, nameRef, whereOpen, setWhereOpen, onKey };
}

export function TitlePopover({ anchorRef }: { anchorRef?: RefObject<HTMLElement | null> }) {
  const { id, node, words } = useActiveDoc();
  const open = useView((s) => s.pop === 'title');
  const closePop = useView((s) => s.closePop);
  const openPop = useView((s) => s.openPop);
  const root = useLibrary((s) => s.root);
  const { fields, patch, commit, nameRef, whereOpen, setWhereOpen, onKey } = useTitlePopoverState(id, open, closePop);

  if (!open || id === null || !node) return null;
  const info = `Created ${formatTime(node.createdMs)} · Modified ${formatTime(node.modifiedMs)} · ${words} words`;

  return (
    <Popover label="Document info" onClose={closePop} anchor={anchorRef ? anchorOf(anchorRef) : undefined} ignoreRef={anchorRef} role="dialog" className="title-pop-panel">
      <div className="title-pop">
        <span className="title-pop__label" aria-hidden="true">Name:</span>
        <input id="title-pop-name" aria-label="Name" ref={nameRef} className="title-pop__field title-pop__field--name" value={fields.name} spellCheck={false}
          onChange={(e) => patch({ name: e.target.value })} onKeyDown={onKey} onBlur={commit} />
        <span className="title-pop__label" aria-hidden="true">Tags:</span>
        <input id="title-pop-tags" aria-label="Tags" className="title-pop__field" value={fields.tags} placeholder="#draft #alice" spellCheck={false}
          onChange={(e) => patch({ tags: e.target.value })} onKeyDown={onKey} onBlur={commit} />
        <span className="title-pop__label">Where:</span>
        <button type="button" className="title-pop__where" aria-label={`Where: ${pathOf({ root }, node.parent)}`}
          aria-expanded={whereOpen} onClick={() => setWhereOpen((w) => !w)}>
          <FolderIcon />
          <span className="title-pop__where-label">{pathOf({ root }, node.parent)}</span>
          <ChevronUpDown />
        </button>
        {whereOpen && <WherePicker docId={id} parent={node.parent} onPicked={() => setWhereOpen(false)} />}
        <span className="title-pop__label" aria-hidden="true">Goal:</span>
        <div className="title-pop__goal-row">
          <input id="title-pop-goal" aria-label="Goal" className="title-pop__field title-pop__field--goal" value={fields.goal} inputMode="numeric" placeholder="None" spellCheck={false}
            onChange={(e) => patch({ goal: e.target.value.replace(/\D/g, '') })} onKeyDown={onKey} onBlur={commit} />
          <span className="title-pop__unit">words</span>
          <span className="title-pop__spacer" />
          <button type="button" className="title-pop__link" onClick={() => openPop('history')}>Version History…</button>
        </div>
        <div className="title-pop__info">{info}</div>
      </div>
    </Popover>
  );
}

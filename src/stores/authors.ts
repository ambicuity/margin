// Saved authorship per document: loaded when a document opens, saved a moment
// after the marks change, flushed before quit / rename / move / trash.

import { create } from 'zustand';
import { getBackend } from '../lib/backend';
import { authorsFileFor, spansFor, type AuthorSpan } from '../lib/authors/spans';
import { useEditor } from './editor';

export const AUTHORS_SAVE_DELAY_MS = 600;

export interface LoadedAuthors {
  docId: string;
  spans: AuthorSpan[];
}

interface AuthorsState {
  /** What disk says for each opened document (stable object per load, for the editor). */
  loaded: Record<string, LoadedAuthors>;
  load(id: string): Promise<void>;
  changed(id: string, spans: AuthorSpan[]): void;
  /** Writes pending marks; false if any couldn't be written. */
  flush(): Promise<boolean>;
}

const pending = new Map<string, AuthorSpan[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

/** False when the marks couldn't be written (quitting and switching libraries then ask or stop). */
async function save(id: string, spans: AuthorSpan[]): Promise<boolean> {
  const text = useEditor.getState().texts[id];
  if (text === undefined) return true;
  try {
    await getBackend().writeAuthors(id, authorsFileFor(text, spans));
    return true;
  } catch (error) {
    console.warn(`Could not save authorship for ${id}`, error);
    // Kept, so a later flush tries again.
    if (!pending.has(id)) pending.set(id, spans);
    return false;
  }
}

export const useAuthors = create<AuthorsState>()((set, get) => ({
  loaded: {},

  load: async (id) => {
    if (get().loaded[id]) return;
    let json: string | null = null;
    try {
      json = await getBackend().readAuthors(id);
    } catch (error) {
      console.warn(`Could not read authorship for ${id}`, error);
    }
    const text = useEditor.getState().texts[id] ?? '';
    set((s) => ({ loaded: { ...s.loaded, [id]: { docId: id, spans: spansFor(json, text) } } }));
  },

  changed: (id, spans) => {
    pending.set(id, spans);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void get().flush(), AUTHORS_SAVE_DELAY_MS);
  },

  flush: async () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const jobs = [...pending];
    pending.clear();
    const results = await Promise.all(jobs.map(([id, spans]) => save(id, spans)));
    return results.every(Boolean);
  },
}));

/** Test helper. */
export function resetAuthors(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  pending.clear();
  useAuthors.setState({ loaded: {} });
}

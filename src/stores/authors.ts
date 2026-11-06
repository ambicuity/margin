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
  flush(): Promise<void>;
}

const pending = new Map<string, AuthorSpan[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function save(id: string, spans: AuthorSpan[]): Promise<void> {
  const text = useEditor.getState().texts[id];
  if (text === undefined) return;
  try {
    await getBackend().writeAuthors(id, authorsFileFor(text, spans));
  } catch (error) {
    console.warn(`Could not save authorship for ${id}`, error);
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
    await Promise.all(jobs.map(([id, spans]) => save(id, spans)));
  },
}));

/** Test helper. */
export function resetAuthors(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  pending.clear();
  useAuthors.setState({ loaded: {} });
}

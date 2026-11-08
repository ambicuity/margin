// margin:// links (Shortcuts "Open URL", other apps, web pages):
//   margin://new?text=…&title=…   a new document
//   margin://open?path=…          a library document (path relative to the library)
//   margin://search?q=…           the command palette on a query
//   margin://write?path=…&text=…&mode=append|prepend|replace&token=…[&open=1]
// Any web page can open such a link, so nothing reaches outside the library or
// brings in unlimited text, and only `write` changes an existing document: it
// must carry the secret token from Settings ▸ Automation (checked when handled).

export type WriteMode = 'append' | 'prepend' | 'replace';

export type MarginLink =
  | { action: 'new'; text: string; title: string | null }
  | { action: 'open'; path: string }
  | { action: 'search'; query: string }
  | { action: 'write'; path: string; text: string; mode: WriteMode; token: string; open: boolean };

/** About 2,000 pages of text. */
export const MAX_URL_TEXT = 5_000_000;
const WRITE_MODES: readonly WriteMode[] = ['append', 'prepend', 'replace'];
const TEXT_FILE_RE = /\.(md|markdown|txt)$/i;
const HAS_EXT_RE = /\.[^./]+$/;
const TRUE_RE = /^(1|true|yes)$/i;
const MAX_TITLE = 120;

/** A library-relative path with no climbing out and no hidden parts (.margin, dotfiles). */
function libraryPath(raw: string | null): string | null {
  if (!raw) return null;
  const parts = raw.replace(/^\/+/, '').split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..' || p.startsWith('.'))) return null;
  return parts.join('/');
}

/** A title usable as a file name. */
function fileTitle(raw: string | null): string | null {
  if (raw === null) return null;
  const title = raw.replace(/[/\\:]/g, '-').replace(/^\.+/, '').trim().slice(0, MAX_TITLE);
  return title || null;
}

/** A text document to write: .md is added to a path without an extension. */
function writablePath(raw: string | null): string | null {
  const path = libraryPath(raw);
  if (!path) return null;
  if (TEXT_FILE_RE.test(path)) return path;
  return HAS_EXT_RE.test(path.split('/').pop() ?? '') ? null : `${path}.md`;
}

function parseWrite(q: URLSearchParams): MarginLink | null {
  const path = writablePath(q.get('path'));
  const mode = (q.get('mode') ?? 'append') as WriteMode;
  const text = q.get('text') ?? '';
  if (!path || !WRITE_MODES.includes(mode) || text.length > MAX_URL_TEXT) return null;
  // No mode writes empty text: a link never empties a document.
  if (!text) return null;
  return { action: 'write', path, text, mode, token: q.get('token') ?? '', open: TRUE_RE.test(q.get('open') ?? '') };
}

export function parseMarginUrl(raw: string): MarginLink | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'margin:') return null;
  const q = url.searchParams;
  switch (url.host.toLowerCase()) {
    case 'new': {
      const text = q.get('text') ?? '';
      return text.length > MAX_URL_TEXT ? null : { action: 'new', text, title: fileTitle(q.get('title')) };
    }
    case 'open': {
      const path = libraryPath(q.get('path'));
      return path ? { action: 'open', path } : null;
    }
    case 'write': return parseWrite(q);
    case 'search':
      // No query just opens search (the Home-screen quick action).
      return { action: 'search', query: (q.get('q') ?? '').slice(0, 500) };
    default:
      return null;
  }
}

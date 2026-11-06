// margin:// links (Shortcuts "Open URL", other apps, web pages):
//   margin://new?text=…&title=…   a new document
//   margin://open?path=…          a library document (path relative to the library)
//   margin://search?q=…           the command palette on a query
// Any web page can open such a link, so nothing here can write into an
// existing document, reach outside the library, or bring in unlimited text.

export type MarginLink =
  | { action: 'new'; text: string; title: string | null }
  | { action: 'open'; path: string }
  | { action: 'search'; query: string };

/** About 200 pages of text. */
export const MAX_URL_TEXT = 500_000;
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

export function parseMarginUrl(raw: string): MarginLink | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'margin:') return null;
  const q = url.searchParams;
  switch (url.host) {
    case 'new': {
      const text = q.get('text') ?? '';
      return text.length > MAX_URL_TEXT ? null : { action: 'new', text, title: fileTitle(q.get('title')) };
    }
    case 'open': {
      const path = libraryPath(q.get('path'));
      return path ? { action: 'open', path } : null;
    }
    case 'search': {
      const query = q.get('q');
      return query ? { action: 'search', query: query.slice(0, 500) } : null;
    }
    default:
      return null;
  }
}

// One preview page: an article whose direct children are the rendered blocks.

import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { fitWideTables, watchWideTables } from './fitTables';

interface PreviewArticleProps {
  html: string;
  style: CSSProperties;
  paged: boolean;
  pageLabel?: string;
  /** A custom template's scoped CSS applies to this article. */
  custom?: boolean;
}

export function PreviewArticle({ html, style, paged, pageLabel, custom }: PreviewArticleProps) {
  const ref = useRef<HTMLElement>(null);
  // Pages are paper: a wide table is scaled to the page (and again once web fonts load).
  useLayoutEffect(() => {
    const article = ref.current;
    if (!article) return undefined;
    fitWideTables(article, { reset: !paged });
    // On screen a wide table scrolls instead: fade its edge while columns are hidden there.
    const stop = paged ? undefined : watchWideTables(article);
    let live = true;
    void document.fonts?.ready.then(() => {
      if (!live) return;
      if (paged) fitWideTables(article);
      else watchWideTables(article)();
    });
    return () => {
      live = false;
      stop?.();
    };
  }, [html, paged, style]);
  return (
    <div data-pv-page="1" className={paged ? 'pv-page pv-page--paged' : 'pv-page'}>
      <article ref={ref} data-pv-article="1" className="pv-article" style={style} data-custom-template={custom ? '' : undefined}
        dangerouslySetInnerHTML={{ __html: html }} />
      {pageLabel && <div className="pv-page__num">{pageLabel}</div>}
    </div>
  );
}

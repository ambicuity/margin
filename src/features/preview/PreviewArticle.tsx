// One preview page: an article whose direct children are the rendered blocks.

import type { CSSProperties } from 'react';

interface PreviewArticleProps {
  html: string;
  style: CSSProperties;
  paged: boolean;
  pageLabel?: string;
}

export function PreviewArticle({ html, style, paged, pageLabel }: PreviewArticleProps) {
  return (
    <div data-pv-page="1" className={paged ? 'pv-page pv-page--paged' : 'pv-page'}>
      <article data-pv-article="1" className="pv-article" style={style} dangerouslySetInnerHTML={{ __html: html }} />
      {pageLabel && <div className="pv-page__num">{pageLabel}</div>}
    </div>
  );
}

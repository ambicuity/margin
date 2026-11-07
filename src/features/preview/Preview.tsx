// Rendered preview of the active document, in Web or paged PDF mode.

import { useMemo, useRef, type CSSProperties, type MouseEvent } from 'react';
import { TEMPLATES } from '../../lib/export/templates';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { Backlinks } from '../document/Backlinks';
import { useTextIndex } from '../library/textIndex';
import { handlePreviewClick } from './previewClicks';
import { PreviewArticle } from './PreviewArticle';
import { PreviewBar } from './PreviewBar';
import { useSplitScrollSync } from './scrollSync';
import { usePreviewHtml } from './usePreviewHtml';
import { useCustomTemplateCss } from './customTemplates';
import { builtinFor } from '../../lib/export/customTemplate';
import { templateRules } from '../../lib/export/templates';
import { pagesFrom, pageSignature, usePagination, useWidth } from './usePagination';
import './preview.css';
import { t } from '../../i18n';

/** Outer HTML of each top-level block of `html`. */
export function splitBlocks(html: string): string[] {
  const template = document.createElement('template');
  template.innerHTML = html;
  return Array.from(template.content.children).map((el) => el.outerHTML);
}

function useRenderedBlocks(): { text: string; blocks: string[] } {
  const text = useEditor((s) => (s.activeId === null ? '' : s.texts[s.activeId] ?? ''));
  const activeId = useEditor((s) => s.activeId);
  const nodes = useLibrary((s) => s.nodes);
  const indexTexts = useTextIndex((s) => s.texts);
  const html = usePreviewHtml(text, nodes, indexTexts, activeId);
  const blocks = useMemo(() => (html ? splitBlocks(html) : []), [html]);
  return { text, blocks };
}

function Pages({ blocks, style, breaks, custom }: { blocks: string[]; style: CSSProperties; breaks: number[] | null; custom: boolean }) {
  if (breaks === null) return <PreviewArticle html={blocks.join('')} style={style} paged={false} custom={custom} />;
  const pages = pagesFrom(blocks, breaks);
  return (
    <>
      {pages.map((page, i) => (
        <PreviewArticle key={i} html={page.join('')} style={style} paged pageLabel={t('{page} of {total}', { page: i + 1, total: pages.length })} custom={custom} />
      ))}
    </>
  );
}

export function Preview() {
  const { text, blocks } = useRenderedBlocks();
  const pdf = useView((s) => s.pkind === 'pdf');
  const template = useSettings((s) => s.template);
  const desk = useRef<HTMLDivElement | null>(null);
  const width = useWidth(desk);
  const breaks = usePagination(desk, pageSignature(text, template, width), pdf && blocks.length > 0);
  const isSplit = useView((s) => s.layout === 'split');
  // Split view (web only; PDF pages are paginated): the preview follows the editor.
  useSplitScrollSync(desk, isSplit && !pdf, blocks);
  const builtinId = builtinFor(template);
  const builtin = TEMPLATES[builtinId];
  const customCss = useCustomTemplateCss();
  const custom = customCss !== '';
  const style: CSSProperties = { fontFamily: builtin.font, fontSize: builtin.size };
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    handlePreviewClick(e.target as HTMLElement, () => e.preventDefault());
  };

  return (
    <div className="preview" data-testid="preview" data-template={custom ? undefined : builtinId}>
      {custom
        ? <style data-testid="custom-template-css">{customCss}</style>
        : <style>{templateRules(builtinId, `.preview[data-template="${builtinId}"] .pv-article`)}</style>}
      <div ref={desk} className={pdf ? 'preview__desk preview__desk--pdf' : 'preview__desk'} onClick={onClick}>
        {blocks.length === 0 ? (
          <div className="preview__empty">{t('No content to preview')}</div>
        ) : pdf ? (
          <Pages blocks={blocks} style={style} breaks={breaks} custom={custom} />
        ) : (
          <>
            <PreviewArticle html={blocks.join('')} style={style} paged={false} custom={custom} />
            <div className="preview__backlinks"><Backlinks /></div>
          </>
        )}
      </div>
      <PreviewBar />
    </div>
  );
}

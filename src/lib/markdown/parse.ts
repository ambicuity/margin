import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

/**
 * Markdown-to-mdast processor shared by the renderer, the outline, and nested
 * document embeds: CommonMark + frontmatter + GFM + math, no Margin plugin.
 */
export function createBaseParser() {
  return unified().use(remarkParse).use(remarkFrontmatter, ['yaml', 'toml']).use(remarkGfm).use(remarkMath);
}

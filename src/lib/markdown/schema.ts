import { defaultSchema, type Options as Schema } from 'rehype-sanitize';

// MathML elements emitted by KaTeX (`output: 'mathml'`). Only presentation
// markup; no `maction`, `annotation-xml`, or foreign content.
const MATHML_TAGS = [
  'math', 'semantics', 'annotation', 'mrow', 'mi', 'mo', 'mn', 'mtext', 'mspace',
  'msup', 'msub', 'msubsup', 'mfrac', 'msqrt', 'mroot', 'mover', 'munder',
  'munderover', 'mtable', 'mtr', 'mtd', 'mstyle', 'menclose', 'mpadded',
  'mphantom', 'mglyph', 'mlabeledtr', 'mmultiscripts', 'mprescripts', 'none',
];

const MATHML_ATTRIBUTES: Schema['attributes'] = {
  math: ['xmlns', 'display'],
  annotation: ['encoding'],
  mi: ['mathvariant'],
  mo: ['stretchy', 'fence', 'separator', 'lspace', 'rspace', 'minsize', 'maxsize', 'accent', 'largeop', 'symmetric', 'movablelimits', 'form', 'mathvariant'],
  mspace: ['width', 'height', 'depth'],
  mstyle: ['scriptlevel', 'displaystyle', 'mathcolor', 'mathsize', 'mathbackground', 'mathvariant'],
  mtable: ['columnalign', 'rowspacing', 'columnspacing', 'columnlines', 'rowlines', 'frame', 'displaystyle'],
  mtd: ['columnalign'],
  mpadded: ['width', 'height', 'depth', 'lspace', 'voffset'],
  menclose: ['notation'],
  mover: ['accent'],
  munder: ['accentunder'],
  munderover: ['accent', 'accentunder'],
  mfrac: ['linethickness', 'numalign', 'denomalign'],
  mrow: ['mathcolor'],
};

const base = defaultSchema;

type AttributeList = NonNullable<Schema['attributes']>[string];

/** Entry name of a sanitize attribute definition (`'x'` or `['x', ...]`). */
function entryName(entry: AttributeList[number]): string {
  return typeof entry === 'string' ? entry : entry[0];
}

/**
 * Tag-specific `className` rules (e.g. `a` only `data-footnote-backref`)
 * shadow the wildcard rule, so drop them and let `'*'` allow any class.
 */
function withoutClassName(attributes: Schema['attributes']): NonNullable<Schema['attributes']> {
  const out: NonNullable<Schema['attributes']> = {};
  for (const [tag, list] of Object.entries(attributes ?? {})) {
    out[tag] = list.filter((entry) => entryName(entry) !== 'className');
  }
  return out;
}

const baseAttributes = withoutClassName(base.attributes);

/**
 * Sanitize schema for Margin preview output. Extends GitHub's default to
 * allow classes everywhere (wikilink, hashtag, missing, embed, katex, hljs),
 * `data-*` attributes, interactive task checkboxes, figures, embed sections,
 * KaTeX MathML, and image sources from `asset:` and `data:` URLs.
 */
export const marginSchema: Schema = {
  ...base,
  // u and mark: underline and highlight written as HTML, harmless and common in prose.
  tagNames: [...(base.tagNames ?? []), 'figure', 'figcaption', 'section', 'input', 'del', 'u', 'mark', ...MATHML_TAGS],
  attributes: {
    ...baseAttributes,
    ...MATHML_ATTRIBUTES,
    '*': [...(baseAttributes['*'] ?? []), 'className', 'data*', 'align'],
    input: [['type', 'checkbox'], 'checked', ['disabled', true], 'ariaLabel'],
    img: [...(baseAttributes.img ?? []), 'alt', 'src'],
  },
  // The default forces `disabled` onto every input; Margin's checkboxes are live.
  required: { ...base.required, input: { type: 'checkbox' } },
  protocols: {
    ...base.protocols,
    src: ['http', 'https', 'data', 'asset'],
  },
};

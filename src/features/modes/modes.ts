// The Focus menu's four groups (focus, syntax, style check, authors): one switch
// each, with options underneath. The native menu, the palette, the in-app View
// menu and the status bar are all built from these definitions.

import { t } from '../../i18n';
import type { IssueKind } from '../../lib/style/styleCheck';
import type { PosClass } from '../../lib/style/pos';
import type { Author, Settings, StyleCategory } from '../../stores/settingsSchema';

export interface ModeOption {
  /** Command id in commandIds.json. */
  id: string;
  label: string;
  isSelected(s: Settings): boolean;
  /** Settings patch for choosing this option. Choosing an option also turns its group on. */
  choose(s: Settings): Partial<Settings>;
}

export interface ModeGroup {
  key: 'focus' | 'syntax' | 'style' | 'authors';
  /** Command id of the group's switch. */
  toggleId: string;
  label: string;
  isOn(s: Settings): boolean;
  toggle(s: Settings): Partial<Settings>;
  options: ModeOption[];
}

const flip = <T>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

type ListKey = 'syntaxKinds' | 'styleKinds' | 'hiddenAuthors';

function listOption(
  id: string, label: string, key: ListKey, value: string, groupKey: 'syntaxOn' | 'styleCheck' | 'authorsHidden',
): ModeOption {
  const listOf = (s: Settings): readonly string[] => s[key];
  return {
    id,
    label,
    isSelected: (s) => listOf(s).includes(value),
    choose: (s) => {
      const next = flip(listOf(s), value);
      return { [key]: next, ...(next.includes(value) ? { [groupKey]: true } : {}) } as Partial<Settings>;
    },
  };
}

const unit = (id: string, label: string, value: Settings['focusUnit']): ModeOption => ({
  id,
  label,
  isSelected: (s) => s.focusUnit === value,
  choose: () => ({ focusUnit: value, focusOn: true }),
});

export const MODE_GROUPS: ModeGroup[] = [
  {
    key: 'focus', toggleId: 'focusToggle', label: t('Focus Mode'),
    isOn: (s) => s.focusOn, toggle: (s) => ({ focusOn: !s.focusOn }),
    options: [
      unit('focusSentence', t('Sentence'), 'sentence'),
      unit('focusParagraph', t('Paragraph'), 'paragraph'),
      { id: 'toggleTypewriter', label: t('Typewriter'), isSelected: (s) => s.typewriter, choose: (s) => ({ typewriter: !s.typewriter }) },
    ],
  },
  {
    key: 'syntax', toggleId: 'toggleSyntax', label: t('Show Syntax'),
    isOn: (s) => s.syntaxOn, toggle: (s) => ({ syntaxOn: !s.syntaxOn }),
    options: [
      listOption('syntaxAdj', t('Adjectives'), 'syntaxKinds', 'adj', 'syntaxOn'),
      listOption('syntaxNoun', t('Nouns'), 'syntaxKinds', 'noun', 'syntaxOn'),
      listOption('syntaxAdv', t('Adverbs'), 'syntaxKinds', 'adv', 'syntaxOn'),
      listOption('syntaxVerb', t('Verbs'), 'syntaxKinds', 'verb', 'syntaxOn'),
      listOption('syntaxConj', t('Conjunctions'), 'syntaxKinds', 'conj', 'syntaxOn'),
    ],
  },
  {
    key: 'style', toggleId: 'toggleStyleCheck', label: t('Style Check'),
    isOn: (s) => s.styleCheck, toggle: (s) => ({ styleCheck: !s.styleCheck }),
    options: [
      listOption('styleFillers', t('Fillers'), 'styleKinds', 'fillers', 'styleCheck'),
      listOption('styleCliches', t('Clichés'), 'styleKinds', 'cliches', 'styleCheck'),
      listOption('styleRedundancies', t('Redundancies'), 'styleKinds', 'redundancies', 'styleCheck'),
      listOption('styleCustom', t('Custom'), 'styleKinds', 'custom', 'styleCheck'),
    ],
  },
  {
    key: 'authors', toggleId: 'toggleAuthors', label: t('Hide Authors'),
    isOn: (s) => s.authorsHidden, toggle: (s) => ({ authorsHidden: !s.authorsHidden }),
    options: [
      listOption('hideHuman', t('Human'), 'hiddenAuthors', 'human', 'authorsHidden'),
      listOption('hideAi', t('AI'), 'hiddenAuthors', 'ai', 'authorsHidden'),
      listOption('hideReference', t('Reference'), 'hiddenAuthors', 'reference', 'authorsHidden'),
    ],
  },
];

/** Which style-check rules each menu category turns on. */
export const STYLE_RULES: Record<StyleCategory, IssueKind[]> = {
  fillers: ['filler', 'weak'],
  cliches: ['cliche'],
  redundancies: ['redundant', 'repeat'],
  custom: ['custom'],
};

/** What the editor applies: everything is empty / 'off' when its group is switched off. */
export function activeModes(s: Settings): {
  focus: 'off' | Settings['focusUnit'];
  syntax: PosClass[];
  style: IssueKind[];
  hiddenAuthors: Author[];
} {
  return {
    focus: s.focusOn ? s.focusUnit : 'off',
    syntax: s.syntaxOn ? s.syntaxKinds : [],
    style: s.styleCheck ? s.styleKinds.flatMap((c) => STYLE_RULES[c]) : [],
    hiddenAuthors: s.authorsHidden ? s.hiddenAuthors : [],
  };
}

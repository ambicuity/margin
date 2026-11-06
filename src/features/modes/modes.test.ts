import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../../stores/settingsSchema';
import { activeModes, MODE_GROUPS } from './modes';

const option = (id: string) => MODE_GROUPS.flatMap((g) => g.options).find((o) => o.id === id)!;
const apply = (s: Settings, patch: Partial<Settings>): Settings => ({ ...s, ...patch });

describe('writing modes', () => {
  it('everything is off by default', () => {
    expect(activeModes(DEFAULT_SETTINGS)).toEqual({ focus: 'off', syntax: [], style: [], hiddenAuthors: [] });
  });

  it('choosing Paragraph turns focus on with that unit; the switch turns it off again', () => {
    let s = apply(DEFAULT_SETTINGS, option('focusParagraph').choose(DEFAULT_SETTINGS));
    expect(activeModes(s).focus).toBe('paragraph');
    s = apply(s, MODE_GROUPS[0]!.toggle(s));
    expect(activeModes(s).focus).toBe('off');
    expect(s.focusUnit).toBe('paragraph');
  });

  it('syntax kinds combine freely, and the switch remembers them while off', () => {
    let s = apply(DEFAULT_SETTINGS, { syntaxKinds: [] });
    s = apply(s, option('syntaxNoun').choose(s));
    s = apply(s, option('syntaxVerb').choose(s));
    expect(activeModes(s).syntax).toEqual(['noun', 'verb']);
    s = apply(s, { syntaxOn: false });
    expect(activeModes(s).syntax).toEqual([]);
    expect(option('syntaxNoun').isSelected(s)).toBe(true);
  });

  it('style categories map to the engine rules', () => {
    const s = apply(DEFAULT_SETTINGS, { styleCheck: true, styleKinds: ['fillers', 'redundancies'] });
    expect(activeModes(s).style).toEqual(['filler', 'weak', 'redundant', 'repeat']);
  });

  it('hiding AI and references by default leaves the writer’s own words', () => {
    const s = apply(DEFAULT_SETTINGS, { authorsHidden: true });
    expect(activeModes(s).hiddenAuthors).toEqual(['ai', 'reference']);
  });
});

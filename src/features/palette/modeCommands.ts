/** Focus menu commands (focus, syntax, style check, authors) and the Mark-as commands. */
import { markAuthor } from '../../editor/extensions/authorship';
import { t } from '../../i18n';
import type { Author } from '../../stores/settingsSchema';
import { MODE_GROUPS, type ModeGroup, type ModeOption } from '../modes/modes';
import type { Behavior, Behaviors } from './commandTypes';
import { flash, prefs, withEditor } from './commandContext';

const CUSTOM_HINT = t('Add your own words in Settings ▸ Style check words');

function optionBehavior(option: ModeOption): Behavior {
  return {
    run: () => {
      const patch = option.choose(prefs());
      prefs().set(patch);
      if (option.id === 'styleCustom' && option.isSelected(prefs()) && prefs().styleCustom.length === 0) flash(CUSTOM_HINT);
    },
    checked: () => option.isSelected(prefs()),
  };
}

function groupBehaviors(group: ModeGroup): Behaviors {
  const out: Behaviors = {
    [group.toggleId]: { run: () => prefs().set(group.toggle(prefs())), checked: () => group.isOn(prefs()) },
  };
  for (const option of group.options) out[option.id] = optionBehavior(option);
  return out;
}

const markAs = (author: Author): Behavior => ({
  run: withEditor((v) => {
    const { from, to } = v.state.selection.main;
    if (from === to) {
      flash(t('Select the text to mark first'));
      return;
    }
    v.dispatch({ effects: markAuthor.of({ from, to, author }) });
  }),
});

export const MODE_COMMANDS: Behaviors = {
  ...Object.assign({}, ...MODE_GROUPS.map(groupBehaviors)),
  markHuman: markAs('human'),
  markAi: markAs('ai'),
  markReference: markAs('reference'),
};

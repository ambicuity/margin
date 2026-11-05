/** A shared effect the React wrapper dispatches when mode settings change, so plugins recompute. */
import { StateEffect, type StateEffectType } from '@codemirror/state';
import type { ViewUpdate } from '@codemirror/view';

export const settingsChanged = StateEffect.define<null>();

/** True when any transaction in `update` carries an effect of `type`. */
export function hasEffect<T>(update: ViewUpdate, type: StateEffectType<T>): boolean {
  return update.transactions.some((tr) => tr.effects.some((effect) => effect.is(type)));
}

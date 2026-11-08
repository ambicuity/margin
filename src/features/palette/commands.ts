/** The single command table behind the native menu, palette, context menus and shortcuts. */
import { useLock } from '../../stores/lock';
import { commandLabel, t } from '../../i18n';
import registry from './commandIds.json';
import { kbdGlyphs } from './accelerators';
import type { Behaviors, Command } from './commandTypes';
import { flash } from './commandContext';
import { can, type Capabilities } from '../../platform';
import { EDIT_COMMANDS } from './editCommands';
import { FILE_COMMANDS } from './fileCommands';
import { MODE_COMMANDS } from './modeCommands';
import { VIEW_COMMANDS } from './viewCommands';

export type { Command } from './commandTypes';

interface RegistryEntry {
  id: string;
  group: string;
  label: string;
  accelerator?: string;
}

const BEHAVIORS: Behaviors = { ...FILE_COMMANDS, ...EDIT_COMMANDS, ...VIEW_COMMANDS, ...MODE_COMMANDS };

export const GROUP_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  registry.groups.map((g) => [g.id, commandLabel(g.label)]),
);

const missing = () => flash(t('That command isn’t available yet'));

function toCommand(entry: RegistryEntry): Command {
  const behavior = BEHAVIORS[entry.id] ?? { run: missing };
  return { id: entry.id, group: entry.group, label: commandLabel(entry.label), kbd: kbdGlyphs(entry.accelerator), ...behavior };
}

let cache: Command[] | null = null;

/** Commands only some devices can carry out (src/platform); the rest are everywhere. */
const NEEDS: Readonly<Partial<Record<string, keyof Capabilities>>> = {
  writingTools: 'writingToolsButton',
  toggleGrammar: 'grammar',
  exportPdf: 'print',
  revealInFinder: 'revealFile',
};

/** Whether this device can run command `id`: the palette and shortcuts offer only those. */
export const isAvailable = (id: string): boolean => {
  const needs = NEEDS[id];
  return needs === undefined || can(needs);
};

/** One Command per registry entry this device can run, in registry order. Behaviours read stores lazily. */
export function buildCommands(): Command[] {
  if (!cache) cache = (registry.commands as RegistryEntry[]).map(toCommand);
  return cache.filter((c) => isAvailable(c.id));
}

export function findCommand(id: string): Command | undefined {
  return buildCommands().find((c) => c.id === id);
}

/** Looks up and runs a command; disabled and unknown ids are ignored, failures flash. */
export async function runCommand(id: string): Promise<void> {
  const cmd = findCommand(id);
  // Locked: menus and shortcuts do nothing until Margin is unlocked.
  if (!cmd || cmd.disabled?.() || useLock.getState().locked) return;
  try {
    await cmd.run();
  } catch (error) {
    console.error(`Command ${id} failed`, error);
    flash(t('Couldn’t run “{command}”', { command: (cmd.dynamicLabel?.() ?? cmd.label).replace(/…$/, '') }));
  }
}

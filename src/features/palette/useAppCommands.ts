/** Wires native menu events, in-app shortcuts and menu check-state sync. Call once in App. */
import { useMenuEvents } from '../../hooks/useMenuEvents';
import { useShortcuts } from '../../hooks/useShortcuts';
import { runCommand } from './commands';
import { useCommandSync } from './useCommandSync';

const run = (id: string): void => {
  void runCommand(id);
};

export function useAppCommands(): void {
  useMenuEvents(run);
  useShortcuts(run);
  useCommandSync();
}

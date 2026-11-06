/** Wires native menu events, in-app shortcuts and menu check-state sync. Call once in App. */
import { useMenuEvents } from '../../hooks/useMenuEvents';
import { useShortcuts } from '../../hooks/useShortcuts';
import { runCommand } from './commands';
import { useCommandSync } from './useCommandSync';

/** A native accelerator and the JS keydown for the same chord can both arrive; keep one. */
export const DUPLICATE_WINDOW_MS = 250;

type Source = 'menu' | 'key';

export function createDeduper(run: (id: string) => void, now: () => number = Date.now) {
  const last = new Map<string, { source: Source; at: number }>();
  return (source: Source) => (id: string): void => {
    const prev = last.get(id);
    const at = now();
    last.set(id, { source, at });
    if (prev && prev.source !== source && at - prev.at < DUPLICATE_WINDOW_MS) return;
    run(id);
  };
}

const fromSource = createDeduper((id) => void runCommand(id));
const fromMenu = fromSource('menu');
const fromKey = fromSource('key');

export function useAppCommands(): void {
  useMenuEvents(fromMenu);
  useShortcuts(fromKey);
  useCommandSync();
}

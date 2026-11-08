import { describe, expect, it, vi } from 'vitest';
import { listenForLinks, type LinkSource } from './urlLinks';

/** Margin's link source with the Rust side's take-once semantics, recording listeners. */
function fakeSource(launch: string[] = []) {
  const listeners = new Set<(urls: string[]) => void>();
  let pending = [...launch];
  const takeLaunchLinks = vi.fn(async () => { const out = pending; pending = []; return out; });
  const source: LinkSource = {
    takeLaunchLinks,
    onOpenUrl: async (fn) => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
  };
  return { listeners, takeLaunchLinks, load: async () => source };
}

describe('listening for margin:// links', () => {
  it('listens once, and stops', async () => {
    const { listeners, load } = fakeSource();
    const stop = listenForLinks(load);
    await vi.waitFor(() => expect(listeners.size).toBe(1));
    stop();
    expect(listeners.size).toBe(0);
  });

  it('React’s double effect: one listener survives, and the run that stays takes the launch link', async () => {
    const { listeners, takeLaunchLinks, load } = fakeSource();
    listenForLinks(load)();
    const stop = listenForLinks(load);
    await vi.waitFor(() => expect(listeners.size).toBe(1));
    await new Promise((r) => setTimeout(r, 10));
    expect(listeners.size).toBe(1);
    // The discarded run never took it (taking hands it out for good).
    expect(takeLaunchLinks).toHaveBeenCalledTimes(1);
    stop();
    expect(listeners.size).toBe(0);
  });
});

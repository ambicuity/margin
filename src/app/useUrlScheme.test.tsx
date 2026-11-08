import { describe, expect, it, vi } from 'vitest';
import { listenForLinks, type LinkSource } from './urlLinks';

/** A deep-link plugin that records its listeners. */
function fakeSource() {
  const listeners = new Set<(urls: string[]) => void>();
  const getCurrent = vi.fn(async () => null as string[] | null);
  const source: LinkSource = {
    getCurrent,
    onOpenUrl: async (fn) => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
  };
  return { listeners, getCurrent, load: async () => source };
}

describe('listening for margin:// links', () => {
  it('listens once, and stops', async () => {
    const { listeners, load } = fakeSource();
    const stop = listenForLinks(load);
    await vi.waitFor(() => expect(listeners.size).toBe(1));
    stop();
    expect(listeners.size).toBe(0);
  });

  it('stopped before listening has started (React’s double effect): no second listener survives', async () => {
    const { listeners, getCurrent, load } = fakeSource();
    // React runs the effect, cleans it up at once, and runs it again.
    listenForLinks(load)();
    const stop = listenForLinks(load);
    await vi.waitFor(() => expect(getCurrent).toHaveBeenCalledTimes(2));
    await new Promise((r) => setTimeout(r, 10));
    expect(listeners.size).toBe(1);
    stop();
    expect(listeners.size).toBe(0);
  });
});

describe('the link that launched Margin', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
  };

  it('is followed once per session, not again on every page reload', async () => {
    const storage = memory();
    const { unhandledLaunchLinks } = await import('./urlLinks');
    expect(unhandledLaunchLinks(['margin://new?title=A'], storage)).toEqual(['margin://new?title=A']);
    // The page reloads; the plugin still reports the same launch link.
    expect(unhandledLaunchLinks(['margin://new?title=A'], storage)).toEqual([]);
    // A later launch with another link is new.
    expect(unhandledLaunchLinks(['margin://new?title=B'], storage)).toEqual(['margin://new?title=B']);
  });

  it('without storage it still works (each link followed)', async () => {
    const { unhandledLaunchLinks } = await import('./urlLinks');
    expect(unhandledLaunchLinks(['margin://x'], null)).toEqual(['margin://x']);
    const broken = { getItem: () => '{not json', setItem: () => { throw new Error('quota'); } };
    expect(unhandledLaunchLinks(['margin://x'], broken)).toEqual(['margin://x']);
  });
});

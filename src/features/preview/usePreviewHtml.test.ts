import { describe, expect, it } from 'vitest';
import { RenderQueue, type WorkerLike } from './usePreviewHtml';

/** A worker that answers when told to. */
function fakeWorker() {
  const posted: unknown[] = [];
  const worker: WorkerLike = {
    onmessage: null, onerror: null,
    postMessage: (job: unknown) => { posted.push(job); },
  };
  const answer = (data: { html: string; error?: string }) => worker.onmessage?.({ data } as MessageEvent);
  return { worker, posted, answer };
}

const input = (text: string) => ({ text, files: [], images: {}, embeds: {} });

describe('the preview render queue', () => {
  it('a render that fails keeps the last good preview instead of blanking it', () => {
    const fake = fakeWorker();
    const queue = new RenderQueue(() => fake.worker);
    const shown: string[] = [];
    queue.post(input('a'), (html) => shown.push(html));
    fake.answer({ html: '<p>a</p>' });
    queue.post(input('b'), (html) => shown.push(html));
    fake.answer({ html: '', error: 'boom' });
    expect(shown).toEqual(['<p>a</p>']);
  });

  it('a newer request replaces the queued one; only the latest waits', () => {
    const fake = fakeWorker();
    const queue = new RenderQueue(() => fake.worker);
    queue.post(input('1'), () => undefined);
    queue.post(input('2'), () => undefined);
    queue.post(input('3'), () => undefined);
    fake.answer({ html: '1' });
    expect(fake.posted.map((j) => (j as { input: { text: string } }).input.text)).toEqual(['1', '3']);
  });
});

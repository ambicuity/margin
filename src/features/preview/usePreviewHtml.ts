// Preview HTML for a document. In the app a Web Worker renders it after a short
// pause in typing, latest text only; where workers don't exist (tests) it
// renders synchronously.

import { useEffect, useMemo, useState } from 'react';
import type { Node } from '../../lib/backend/types';
import { renderInput, type RenderInput } from '../../lib/markdown/renderInput';
import { buildRenderInput } from './renderOptions';

export const PREVIEW_DEBOUNCE_MS = 150;

type Deliver = (html: string) => void;

/** One worker, one job in flight; newer requests replace the queued one. */
class RenderQueue {
  private worker: Worker | null = null;
  private busy = false;
  private queued: { input: RenderInput; deliver: Deliver } | null = null;
  private deliver: Deliver | null = null;

  post(input: RenderInput, deliver: Deliver): void {
    this.queued = { input, deliver };
    if (!this.busy) this.next();
  }

  private start(): Worker {
    const worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ html: string; error?: string }>) => {
      if (event.data.error) console.error('Preview render failed', event.data.error);
      this.finish(event.data.html);
    };
    worker.onerror = (event) => {
      console.error('Preview worker crashed', event.message);
      this.worker = null;
      this.finish('');
    };
    return worker;
  }

  private finish(html: string): void {
    this.busy = false;
    this.deliver?.(html);
    this.next();
  }

  private next(): void {
    const job = this.queued;
    if (!job) return;
    this.queued = null;
    this.busy = true;
    this.deliver = job.deliver;
    this.worker ??= this.start();
    this.worker.postMessage({ seq: 0, input: job.input });
  }
}

let queue: RenderQueue | null = null;

function useWorkerHtml(text: string, nodes: Node[], texts: Record<string, string>): string {
  const [html, setHtml] = useState('');
  useEffect(() => {
    if (!text.trim()) {
      setHtml('');
      return undefined;
    }
    const timer = setTimeout(() => {
      queue ??= new RenderQueue();
      queue.post(buildRenderInput(text, nodes, texts), setHtml);
    }, PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, nodes, texts]);
  return html;
}

function useSyncHtml(text: string, nodes: Node[], texts: Record<string, string>): string {
  return useMemo(() => (text.trim() ? renderInput(buildRenderInput(text, nodes, texts)) : ''), [text, nodes, texts]);
}

export const usePreviewHtml = typeof Worker === 'undefined' ? useSyncHtml : useWorkerHtml;

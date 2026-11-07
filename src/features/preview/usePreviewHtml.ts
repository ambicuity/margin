// Preview HTML for a document. In the app a Web Worker renders it after a short
// pause in typing, latest text only; where workers don't exist (tests) it
// renders synchronously.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Node } from '../../lib/backend/types';
import { renderInput, type RenderInput } from '../../lib/markdown/renderInput';
import { buildRenderInput } from './renderOptions';

export const PREVIEW_DEBOUNCE_MS = 150;

type Deliver = (html: string) => void;

/** What the queue needs of a Worker (tests pass a stand-in). */
export interface WorkerLike {
  onmessage: ((event: MessageEvent<{ html: string; error?: string }>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(job: unknown): void;
}

const startWorker = (): WorkerLike => new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;

/**
 * One worker, one job in flight; newer requests replace the queued one. A render
 * that fails delivers nothing: the last good preview stays on screen.
 */
export class RenderQueue {
  constructor(private readonly create: () => WorkerLike = startWorker) {}

  private worker: WorkerLike | null = null;
  private busy = false;
  private queued: { input: RenderInput; deliver: Deliver } | null = null;
  private deliver: Deliver | null = null;

  post(input: RenderInput, deliver: Deliver): void {
    this.queued = { input, deliver };
    if (!this.busy) this.next();
  }

  private start(): WorkerLike {
    const worker = this.create();
    worker.onmessage = (event) => {
      if (event.data.error) {
        console.error('Preview render failed', event.data.error);
        this.finish(null);
      } else this.finish(event.data.html);
    };
    worker.onerror = (event) => {
      console.error('Preview worker crashed', event.message);
      this.worker = null;
      this.finish(null);
    };
    return worker;
  }

  private finish(html: string | null): void {
    this.busy = false;
    if (html !== null) this.deliver?.(html);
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

function useWorkerHtml(text: string, nodes: Node[], texts: Record<string, string>, docKey: string | null = null): string {
  const [html, setHtml] = useState('');
  /**
   * Bumped when the document changes and on unmount: another document's render
   * is never shown. Within one document every render may show (the preview keeps
   * up while typing instead of waiting for a pause).
   */
  const generation = useRef(0);
  useEffect(() => { generation.current++; }, [docKey]);
  useEffect(() => {
    const mine = generation.current;
    if (!text.trim()) {
      setHtml('');
      return undefined;
    }
    const timer = setTimeout(() => {
      queue ??= new RenderQueue();
      queue.post(buildRenderInput(text, nodes, texts), (result) => { if (generation.current === mine) setHtml(result); });
    }, PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, nodes, texts]);
  useEffect(() => () => { generation.current++; }, []);
  return html;
}

function useSyncHtml(text: string, nodes: Node[], texts: Record<string, string>, _docKey: string | null = null): string {
  return useMemo(() => (text.trim() ? renderInput(buildRenderInput(text, nodes, texts)) : ''), [text, nodes, texts]);
}

export const usePreviewHtml = typeof Worker === 'undefined' ? useSyncHtml : useWorkerHtml;

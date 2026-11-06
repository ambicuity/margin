// Renders Markdown off the main thread so typing never waits for the preview.
import { renderInput, type RenderInput } from '../../lib/markdown/renderInput';

interface Job {
  seq: number;
  input: RenderInput;
}

self.onmessage = (event: MessageEvent<Job>) => {
  const { seq, input } = event.data;
  try {
    self.postMessage({ seq, html: renderInput(input) });
  } catch (error) {
    self.postMessage({ seq, html: '', error: String(error) });
  }
};

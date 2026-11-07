import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setupWelcomeLibrary } from '../features/document/testSetup';
import { useEditor } from '../stores/editor';
import { useView } from '../stores/view';
import { followScriptLink, frontDocumentReporter } from './scripting';

describe('AppleScript in the page', () => {
  let backend: Awaited<ReturnType<typeof setupWelcomeLibrary>>;
  beforeEach(async () => { backend = await setupWelcomeLibrary(); });

  it('a script command goes through the same checked link handling as margin://', async () => {
    await followScriptLink('margin://new?text=From+AppleScript&title=Script');
    expect(backend.files.get('Script.md')).toBe('From AppleScript');
    await followScriptLink('margin://open?path=..%2Fsecret.md');
    expect(useView.getState().toast).toBe('Margin can’t open that link');
  });

  it('tells the Rust side which document is open, and only when it changes', async () => {
    const report = vi.fn();
    const stop = frontDocumentReporter(report);
    await useEditor.getState().open('Research/Earth.md');
    await useEditor.getState().open('Research/Earth.md');
    await useEditor.getState().open('Welcome.md');
    stop();
    const reported = report.mock.calls.map((c) => c[0] as string | null);
    expect(reported.slice(1)).toEqual(['Research/Earth.md', 'Welcome.md']);
    expect(reported[0]).not.toBe('Research/Earth.md');
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initialViewState, useView, ZEN_TOAST } from './view';

describe('useView', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useView.setState({ ...initialViewState });
  });

  it('starts with sidebar and list open and default widths', () => {
    const s = useView.getState();
    expect(s.sidebar).toBe(true);
    expect(s.list).toBe(true);
    expect(s.preview).toBe(false);
    expect(s.sideW).toBe(220);
    expect(s.listW).toBe(300);
    expect(s.pop).toBeNull();
    expect(s.ctx).toBeNull();
  });

  it('toggle flips a panel flag', () => {
    useView.getState().toggle('sidebar');
    expect(useView.getState().sidebar).toBe(false);
    useView.getState().toggle('preview');
    expect(useView.getState().preview).toBe(true);
  });

  it('flash shows a toast and clears it after 2600 ms', () => {
    useView.getState().flash('Saved');
    expect(useView.getState().toast).toBe('Saved');
    vi.advanceTimersByTime(2599);
    expect(useView.getState().toast).toBe('Saved');
    vi.advanceTimersByTime(1);
    expect(useView.getState().toast).toBe('');
  });

  it('a second flash restarts the timer', () => {
    useView.getState().flash('One');
    vi.advanceTimersByTime(2000);
    useView.getState().flash('Two');
    vi.advanceTimersByTime(2000);
    expect(useView.getState().toast).toBe('Two');
    vi.advanceTimersByTime(600);
    expect(useView.getState().toast).toBe('');
  });

  it('openPop and closePop manage the popover, closing the context menu', () => {
    useView.getState().openCtx({ kind: 'file', id: 'Welcome.md', x: 1, y: 2 });
    useView.getState().openPop('title');
    expect(useView.getState().pop).toBe('title');
    expect(useView.getState().ctx).toBeNull();
    useView.getState().closePop();
    expect(useView.getState().pop).toBeNull();
  });

  it('setLayout and setPkind update their fields', () => {
    const v = useView.getState();
    v.setLayout('split');
    v.setPkind('pdf');
    expect(useView.getState().layout).toBe('split');
    expect(useView.getState().pkind).toBe('pdf');
  });

  it('set merges a partial without touching other fields', () => {
    useView.getState().set({ sideW: 260, listFocus: true });
    expect(useView.getState().sideW).toBe(260);
    expect(useView.getState().listFocus).toBe(true);
    expect(useView.getState().listW).toBe(300);
  });

  it('distraction free hides every panel and puts the same layout back on exit', () => {
    useView.setState({ sidebar: false, list: true, preview: true });
    useView.getState().setZen(true);
    let s = useView.getState();
    expect(s.zen).toBe(true);
    expect([s.sidebar, s.list, s.preview]).toEqual([false, false, false]);

    useView.getState().setZen(false);
    s = useView.getState();
    expect(s.zen).toBe(false);
    expect([s.sidebar, s.list, s.preview]).toEqual([false, true, true]);
  });

  it('entering or leaving twice changes nothing', () => {
    useView.getState().setZen(true);
    useView.getState().setZen(true);
    useView.getState().setZen(false);
    useView.getState().setZen(false);
    const s = useView.getState();
    expect([s.zen, s.sidebar, s.list]).toEqual([false, true, true]);
  });

  it('leaving Distraction Free clears the toast that explained it', () => {
    useView.getState().setZen(true);
    useView.getState().flash(ZEN_TOAST);
    useView.getState().setZen(false);
    expect(useView.getState().toast).toBe('');
  });

  it('leaving Distraction Free keeps an unrelated toast', () => {
    useView.getState().setZen(true);
    useView.getState().flash('Could not save Welcome.md');
    useView.getState().setZen(false);
    expect(useView.getState().toast).toBe('Could not save Welcome.md');
  });

  it('the inspector opens on a tab, switches tabs, and closes when its tab is chosen again', () => {
    const view = useView.getState();
    expect(view.inspector).toBeNull();
    useView.getState().toggleInspector('outline');
    expect(useView.getState().inspector).toBe('outline');
    useView.getState().toggleInspector('statistics');
    expect(useView.getState().inspector).toBe('statistics');
    useView.getState().toggleInspector('statistics');
    expect(useView.getState().inspector).toBeNull();
  });

  it('Distraction Free hides the inspector and brings it back', () => {
    useView.getState().toggleInspector('outline');
    useView.getState().setZen(true);
    expect(useView.getState().inspector).toBeNull();
    useView.getState().setZen(false);
    expect(useView.getState().inspector).toBe('outline');
  });
});

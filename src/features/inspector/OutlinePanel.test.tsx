import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { outline } from '../../lib/markdown/outline';
import { useEditor } from '../../stores/editor';
import { useView } from '../../stores/view';
import { setupWelcomeLibrary, WELCOME_ID } from '../document/testSetup';
import { OutlinePanel } from './OutlinePanel';

const text = () => useEditor.getState().texts[WELCOME_ID]!;
const headingButton = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

describe('OutlinePanel', () => {
  beforeEach(async () => {
    await setupWelcomeLibrary();
  });

  it('lists every heading, indented by level, in a labelled navigation', () => {
    render(<OutlinePanel />);
    const nav = screen.getByRole('navigation', { name: 'Outline' });
    const items = nav.querySelectorAll('button');
    expect(items).toHaveLength(outline(text()).length);
    expect(items[0]).toHaveTextContent('Welcome to Margin');
    expect(items[0]!.dataset.level).toBe('1');
    expect(items[1]!.dataset.level).toBe('2');
  });

  it('marks the section the caret is in, and follows the caret', () => {
    render(<OutlinePanel />);
    act(() => useEditor.getState().setCaret(text().indexOf('Write plain text first')));
    expect(headingButton('Start')).toHaveAttribute('aria-current', 'location');
    act(() => useEditor.getState().setCaret(text().indexOf('Folders, Recents')));
    expect(headingButton('Organize')).toHaveAttribute('aria-current', 'location');
    expect(headingButton('Start')).not.toHaveAttribute('aria-current');
  });

  it('clicking a heading puts the caret there', () => {
    render(<OutlinePanel />);
    fireEvent.click(headingButton('Search'));
    expect(useEditor.getState().caret).toBe(text().indexOf('## Search'));
  });

  it('Option-Down moves a section below the next one and keeps it selected', () => {
    render(<OutlinePanel />);
    fireEvent.keyDown(headingButton('Focus'), { key: 'ArrowDown', altKey: true });
    const titles = outline(text()).map((e) => e.text);
    expect(titles.slice(1, 4)).toEqual(['Start', 'Focus', 'Organize']);
    expect(headingButton('Focus')).toHaveFocus();
  });

  it('arrow keys move between headings', () => {
    render(<OutlinePanel />);
    headingButton('Focus').focus();
    fireEvent.keyDown(headingButton('Focus'), { key: 'ArrowDown' });
    expect(headingButton('Start')).toHaveFocus();
  });

  it('shows how to add headings when there are none', () => {
    act(() => useEditor.getState().setText(WELCOME_ID, 'Just a paragraph.'));
    render(<OutlinePanel />);
    expect(screen.getByText('No headings yet')).toBeInTheDocument();
  });

  it('is one Tab stop, on the current section, and each row explains how to move it (review #6)', () => {
    act(() => useEditor.getState().setCaret(text().indexOf('Folders, Recents')));
    render(<OutlinePanel />);
    const tabbable = screen.getAllByRole('button').filter((b) => b.tabIndex === 0);
    expect(tabbable).toEqual([headingButton('Organize')]);
    expect(headingButton('Organize')).toHaveAccessibleDescription(/move its section/);
  });

  it('announces a move', () => {
    render(<OutlinePanel />);
    fireEvent.keyDown(headingButton('Focus'), { key: 'ArrowDown', altKey: true });
    expect(useView.getState().toast).toBe('Moved “Focus” down');
  });
});

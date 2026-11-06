import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MockBackend } from '../../lib/backend/mock';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { setupWelcomeLibrary, WELCOME_ID } from './testSetup';
import { TitlePopover } from './TitlePopover';
import { setTitleIntent } from '../palette/intents';

let backend: MockBackend;

describe('TitlePopover', () => {
  beforeEach(async () => {
    backend = await setupWelcomeLibrary();
    useView.setState({ pop: 'title' });
  });

  it('selects the base name on open and shows the info line', () => {
    render(<TitlePopover />);
    const name = screen.getByLabelText('Name') as HTMLInputElement;
    expect(name).toHaveValue('Welcome.md');
    expect(name.selectionStart).toBe(0);
    expect(name.selectionEnd).toBe('Welcome'.length);
    expect(screen.getByText(/Created .* · Modified .* · \d+ words/)).toBeInTheDocument();
  });

  it('renames the file on Enter, appending .md, and remaps the active id', async () => {
    render(<TitlePopover />);
    const name = screen.getByLabelText('Name');
    fireEvent.change(name, { target: { value: 'Hello' } });
    await act(async () => {
      fireEvent.keyDown(name, { key: 'Enter' });
    });
    await waitFor(() => expect(backend.files.has('Hello.md')).toBe(true));
    expect(backend.files.has(WELCOME_ID)).toBe(false);
    expect(useEditor.getState().activeId).toBe('Hello.md');
    expect(useView.getState().pop).toBeNull();
  });

  it('parses the tags field into tagsMeta', async () => {
    render(<TitlePopover />);
    const tags = screen.getByLabelText('Tags');
    fireEvent.change(tags, { target: { value: '#a #b' } });
    await act(async () => {
      fireEvent.keyDown(tags, { key: 'Enter' });
    });
    await waitFor(() => expect(useLibrary.getState().tagsMeta[WELCOME_ID]).toEqual(['a', 'b']));
  });

  it('stores a numeric word goal', async () => {
    render(<TitlePopover />);
    const goal = screen.getByLabelText('Goal');
    fireEvent.change(goal, { target: { value: '500' } });
    await act(async () => {
      fireEvent.blur(goal);
    });
    await waitFor(() => expect(useLibrary.getState().goals[WELCOME_ID]).toBe(500));
  });

  it('moves the document from the Where picker', async () => {
    render(<TitlePopover />);
    await act(async () => {
      screen.getByRole('button', { name: /^Where/ }).click();
    });
    await act(async () => {
      screen.getByRole('option', { name: 'Research' }).click();
    });
    await waitFor(() => expect(useEditor.getState().activeId).toBe('Research/Welcome.md'));
  });

  it('opens version history', async () => {
    render(<TitlePopover />);
    await act(async () => {
      screen.getByRole('button', { name: /Version History/ }).click();
    });
    expect(useView.getState().pop).toBe('history');
  });

  it('opens the Where picker when the command layer asks to move the document', () => {
    setTitleIntent('move');
    render(<TitlePopover />);
    expect(screen.getByRole('button', { name: /^Where:/ })).toHaveAttribute('aria-expanded', 'true');
  });
});

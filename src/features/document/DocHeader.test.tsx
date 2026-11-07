import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useEditor } from '../../stores/editor';
import { useView } from '../../stores/view';
import { DocHeader } from './DocHeader';
import { setupWelcomeLibrary } from './testSetup';

describe('DocHeader', () => {
  beforeEach(async () => {
    await setupWelcomeLibrary();
  });

  it('shows the active document name without its extension', () => {
    render(<DocHeader />);
    expect(screen.getByRole('button', { name: /Welcome/ })).toBeInTheDocument();
    expect(screen.queryByText('Welcome.md')).not.toBeInTheDocument();
  });

  it('disables back and forward when history is empty', () => {
    render(<DocHeader />);
    expect(screen.getByRole('button', { name: /^Back/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Forward/ })).toBeDisabled();
  });

  it('enables back after another document was opened and navigates on click', async () => {
    await useEditor.getState().open('Research/Earth.md');
    render(<DocHeader />);
    const back = screen.getByRole('button', { name: /^Back/ });
    expect(back).toBeEnabled();
    await act(async () => {
      back.click();
    });
    expect(useEditor.getState().activeId).toBe('Welcome.md');
  });

  it('back and forward name the document they go to', async () => {
    await useEditor.getState().open('Research/Earth.md');
    render(<DocHeader />);
    expect(screen.getByRole('button', { name: 'Back to Welcome' })).toHaveAttribute('title', 'Back to Welcome  ⌘[');
    await act(async () => {
      screen.getByRole('button', { name: /^Back/ }).click();
    });
    expect(screen.getByRole('button', { name: 'Forward to Earth' })).toBeEnabled();
  });

  it('toggles the preview and opens the search popover', async () => {
    render(<DocHeader />);
    await act(async () => {
      screen.getByRole('button', { name: /^Preview/ }).click();
    });
    expect(useView.getState().preview).toBe(true);
    await act(async () => {
      screen.getByRole('button', { name: /^Search/ }).click();
    });
    expect(useView.getState().pop).toBe('search');
  });

  it('opens the title popover from the title button', async () => {
    render(<DocHeader />);
    await act(async () => {
      screen.getByRole('button', { name: /Welcome/ }).click();
    });
    expect(useView.getState().pop).toBe('title');
    expect(screen.getByLabelText('Name')).toHaveValue('Welcome.md');
  });


  it('lets the header drag the window', () => {
    render(<DocHeader />);
    expect(screen.getByTestId('doc-header')).toHaveAttribute('data-tauri-drag-region');
  });

  it('with the sidebar hidden, it offers it back', () => {
    act(() => useView.getState().set({ sidebar: false, list: true, zen: false }));
    render(<DocHeader />);
    fireEvent.click(screen.getByRole('button', { name: 'Show sidebar' }));
    expect(useView.getState()).toMatchObject({ list: true, sidebar: true });
    expect(screen.queryByRole('button', { name: 'Show sidebar' })).toBeNull();
  });

  it('with the library list hidden, it offers it back; with the sidebar too, both come back', () => {
    act(() => useView.getState().set({ sidebar: true, list: true, zen: false }));
    render(<DocHeader />);
    expect(screen.queryByRole('button', { name: /^Show (library|sidebar)$/ })).toBeNull();

    act(() => useView.getState().set({ list: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Show library' }));
    expect(useView.getState()).toMatchObject({ list: true, sidebar: true });

    act(() => useView.getState().set({ sidebar: false, list: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Show sidebar' }));
    expect(useView.getState()).toMatchObject({ list: true, sidebar: true });
  });

  it('in Zen nothing but the text: no panel buttons', () => {
    act(() => useView.getState().set({ sidebar: false, list: false, zen: true }));
    render(<DocHeader />);
    expect(screen.queryByRole('button', { name: /^Show (library|sidebar)$/ })).toBeNull();
    act(() => useView.getState().set({ zen: false, sidebar: true, list: true }));
  });
});


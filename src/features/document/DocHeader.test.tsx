import { act, render, screen } from '@testing-library/react';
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
});

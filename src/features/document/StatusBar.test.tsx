import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { WELCOME_LIBRARY } from '../../lib/backend';
import { readingMinutes, wordCount } from '../../lib/text/words';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { StatusBar } from './StatusBar';
import { setupWelcomeLibrary, WELCOME_ID } from './testSetup';

const words = wordCount(WELCOME_LIBRARY[WELCOME_ID] as string);

describe('StatusBar', () => {
  beforeEach(async () => {
    await setupWelcomeLibrary();
  });

  it('shows the word count and reading time without a goal', () => {
    render(<StatusBar />);
    expect(screen.getByText(`${words} words · ${readingMinutes(words)} min read`)).toBeInTheDocument();
    expect(screen.queryByTestId('goal-ring')).not.toBeInTheDocument();
  });

  it('switches to progress against the goal', async () => {
    render(<StatusBar />);
    await act(async () => {
      useLibrary.getState().setGoal(WELCOME_ID, 500);
    });
    const pct = Math.round(Math.min(1, words / 500) * 100);
    expect(screen.getByText(`${words} of 500 words · ${pct}%`)).toBeInTheDocument();
    expect(screen.getByTestId('goal-ring')).toBeInTheDocument();
  });

  it('lists the active modes', async () => {
    render(<StatusBar />);
    await act(async () => {
      useView.getState().setFocus('sentence');
      useSettings.getState().set({ syntax: 'all', styleCheck: true });
    });
    expect(screen.getByText('Focus: sentence · Syntax: all · Style check')).toBeInTheDocument();
  });

  it('opens the palette and the title popover', async () => {
    render(<StatusBar />);
    await act(async () => {
      screen.getByRole('button', { name: /Commands/ }).click();
    });
    expect(useView.getState().pop).toBe('palette');
    await act(async () => {
      screen.getByRole('button', { name: /Set a word goal/ }).click();
    });
    expect(useView.getState().pop).toBe('title');
  });
});

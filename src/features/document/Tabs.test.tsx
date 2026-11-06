import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useEditor } from '../../stores/editor';
import { useView } from '../../stores/view';
import { Tabs } from './Tabs';
import { setupWelcomeLibrary } from './testSetup';

const EARTH = 'Research/Earth.md';

describe('Tabs', () => {
  beforeEach(async () => {
    await setupWelcomeLibrary();
  });

  it('renders nothing with a single tab', () => {
    const { container } = render(<Tabs />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists tabs without extensions and marks the active one', async () => {
    await useEditor.getState().openInTab(EARTH);
    render(<Tabs />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Welcome', 'Earth']);
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
  });

  it('switches on click and closes with the × button', async () => {
    await useEditor.getState().openInTab(EARTH);
    render(<Tabs />);
    await act(async () => {
      screen.getByRole('tab', { name: 'Welcome' }).click();
    });
    expect(useEditor.getState().activeId).toBe('Welcome.md');
    await act(async () => {
      screen.getByRole('button', { name: 'Close Earth' }).click();
    });
    expect(useEditor.getState().tabs).toEqual(['Welcome.md']);
  });

  it('closes a tab on middle click and opens the palette in tab mode from +', async () => {
    await useEditor.getState().openInTab(EARTH);
    render(<Tabs />);
    await act(async () => {
      fireEvent(screen.getByRole('tab', { name: 'Earth' }), new MouseEvent('auxclick', { bubbles: true, button: 1 }));
    });
    expect(useEditor.getState().tabs).toEqual(['Welcome.md']);
    act(() => {
      useEditor.setState({ tabs: ['Welcome.md', EARTH] });
    });
    await act(async () => {
      screen.getByRole('button', { name: /New tab/ }).click();
    });
    expect(useView.getState().pop).toBe('palette:tab');
  });
});

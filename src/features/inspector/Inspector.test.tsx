import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useView } from '../../stores/view';
import { DocumentPane } from '../document/DocumentPane';
import { setupWelcomeLibrary } from '../document/testSetup';

describe('Inspector', () => {
  beforeEach(async () => {
    await setupWelcomeLibrary();
  });

  it('is closed until a tab is chosen, and shows that tab', () => {
    render(<DocumentPane />);
    expect(screen.queryByRole('complementary', { name: 'Inspector' })).toBeNull();
    act(() => useView.getState().toggleInspector('outline'));
    expect(screen.getByRole('complementary', { name: 'Inspector' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Outline' })).toBeInTheDocument();
  });

  it('the switch at the top changes tabs', () => {
    render(<DocumentPane />);
    act(() => useView.getState().toggleInspector('outline'));
    fireEvent.click(screen.getByRole('radio', { name: 'Statistics' }));
    expect(useView.getState().inspector).toBe('statistics');
    expect(screen.getByRole('group', { name: 'Document' })).toBeInTheDocument();
  });

  it('stays hidden when the preview fills the pane', () => {
    render(<DocumentPane />);
    act(() => useView.getState().set({ inspector: 'outline', preview: true, layout: 'full' }));
    expect(screen.queryByRole('complementary', { name: 'Inspector' })).toBeNull();
  });
});

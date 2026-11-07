import { act, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { SnippetsRows } from './SnippetsRows';

describe('Settings ▸ Snippets', () => {
  beforeEach(() => useSettings.setState({ ...DEFAULT_SETTINGS, snippets: [] }));

  test('add a snippet: it is saved once it has an abbreviation and text', () => {
    render(<SnippetsRows />);
    fireEvent.click(screen.getByRole('button', { name: 'Add Snippet' }));
    const abbr = screen.getByRole('textbox', { name: 'Abbreviation 1' });
    fireEvent.change(abbr, { target: { value: 'sig' } });
    fireEvent.blur(abbr);
    expect(useSettings.getState().snippets).toEqual([]);
    expect(screen.getByRole('textbox', { name: 'Abbreviation 1' })).toHaveValue('sig');
    const text = screen.getByRole('textbox', { name: 'Snippet text 1' });
    fireEvent.change(text, { target: { value: 'Best,\n{cursor}' } });
    fireEvent.blur(text);
    expect(useSettings.getState().snippets).toEqual([{ abbr: 'sig', text: 'Best,\n{cursor}' }]);
  });

  test('a bad or repeated abbreviation is explained and not saved', () => {
    useSettings.setState({ snippets: [{ abbr: 'sig', text: 'A' }] });
    render(<SnippetsRows />);
    fireEvent.click(screen.getByRole('button', { name: 'Add Snippet' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Abbreviation 2' }), { target: { value: 'sig' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Snippet text 2' }), { target: { value: 'B' } });
    fireEvent.blur(screen.getByRole('textbox', { name: 'Snippet text 2' }));
    expect(screen.getByText('Already used by another snippet')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Abbreviation 2' }), { target: { value: 'two words' } });
    expect(screen.getByText('One word, without spaces')).toBeInTheDocument();
    expect(useSettings.getState().snippets).toEqual([{ abbr: 'sig', text: 'A' }]);
  });

  test('remove a snippet; snippets changed elsewhere show up', () => {
    useSettings.setState({ snippets: [{ abbr: 'a', text: 'A' }, { abbr: 'b', text: 'B' }] });
    render(<SnippetsRows />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove snippet a' }));
    expect(useSettings.getState().snippets).toEqual([{ abbr: 'b', text: 'B' }]);
    act(() => useSettings.setState({ snippets: [{ abbr: 'c', text: 'C' }] }));
    expect(screen.getByRole('textbox', { name: 'Abbreviation 1' })).toHaveValue('c');
  });
});

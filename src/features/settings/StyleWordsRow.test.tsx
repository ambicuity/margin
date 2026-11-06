import { fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { StyleWordsRow } from './StyleWordsRow';

describe('StyleWordsRow', () => {
  beforeEach(() => useSettings.setState({ ...DEFAULT_SETTINGS }));

  const field = () => screen.getByRole('textbox', { name: /Style check words/ });

  test('saves words, regular expressions with commas, and exceptions on blur', () => {
    render(<StyleWordsRow />);
    fireEvent.change(field(), { target: { value: 'synergy, /\\bre-?use{1,2}\\b/\n-very well' } });
    fireEvent.blur(field());
    expect(useSettings.getState().styleCustom).toEqual(['synergy', '/\\bre-?use{1,2}\\b/', '-very well']);
  });

  test('keeps long patterns intact', () => {
    const long = `/${'a|'.repeat(60)}b/`;
    render(<StyleWordsRow />);
    fireEvent.change(field(), { target: { value: long } });
    fireEvent.blur(field());
    expect(useSettings.getState().styleCustom).toEqual([long]);
  });

  test('names a pattern that is not valid, without dropping it', () => {
    useSettings.setState({ styleCustom: ['/(oops/', 'fine'] });
    render(<StyleWordsRow />);
    expect(screen.getByRole('status')).toHaveTextContent('/(oops/');
    expect(field()).toHaveAccessibleDescription(/\/\(oops\//);
  });

  test('shows no message when every pattern is valid', () => {
    useSettings.setState({ styleCustom: ['/ok/', 'fine'] });
    render(<StyleWordsRow />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

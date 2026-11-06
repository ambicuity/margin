import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { Toast } from './Toast';
import { initialViewState, useView } from '../../stores/view';

describe('Toast', () => {
  beforeEach(() => useView.setState({ ...initialViewState }));

  it('shows the view toast as a status pill', () => {
    render(<Toast />);
    expect(screen.getByRole('status')).not.toHaveClass('toast--on');
    act(() => useView.getState().flash('Saved'));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    expect(screen.getByRole('status')).toHaveClass('toast--on');
  });
});

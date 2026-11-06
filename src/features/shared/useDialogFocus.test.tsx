import { render } from '@testing-library/react';
import { useRef } from 'react';
import { useDialogFocus } from './useDialogFocus';

function Dialog() {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  return <div ref={ref} role="dialog" aria-label="Test" tabIndex={-1} />;
}

describe('useDialogFocus', () => {
  test('takes focus on open and gives it back on close', () => {
    const editor = document.createElement('div');
    editor.tabIndex = 0;
    document.body.appendChild(editor);
    editor.focus();

    const { getByRole, unmount } = render(<Dialog />);
    expect(document.activeElement).toBe(getByRole('dialog'));

    unmount();
    expect(document.activeElement).toBe(editor);
    editor.remove();
  });
});

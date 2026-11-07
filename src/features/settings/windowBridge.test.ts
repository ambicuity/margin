import { describe, expect, it } from 'vitest';
import { parseLibraryAction } from './windowBridge';

describe('parseLibraryAction', () => {
  it('accepts the two library actions', () => {
    expect(parseLibraryAction({ action: 'restore-samples' })).toEqual({ action: 'restore-samples' });
    expect(parseLibraryAction({ action: 'switch-root', path: '/Users/me/Notes' }))
      .toEqual({ action: 'switch-root', path: '/Users/me/Notes' });
  });

  it('accepts absolute paths on other systems too', () => {
    expect(parseLibraryAction({ action: 'switch-root', path: 'C:\\Users\\me\\Notes' })).not.toBeNull();
    expect(parseLibraryAction({ action: 'switch-root', path: 'D:/Notes' })).not.toBeNull();
    expect(parseLibraryAction({ action: 'switch-root', path: '\\\\server\\share' })).not.toBeNull();
    expect(parseLibraryAction({ action: 'switch-root', path: 'C:relative' })).toBeNull();
  });

  it('rejects anything else', () => {
    expect(parseLibraryAction(null)).toBeNull();
    expect(parseLibraryAction({ action: 'delete-everything' })).toBeNull();
    expect(parseLibraryAction({ action: 'switch-root' })).toBeNull();
    expect(parseLibraryAction({ action: 'switch-root', path: '' })).toBeNull();
    expect(parseLibraryAction({ action: 'switch-root', path: 'relative/path' })).toBeNull();
  });
});

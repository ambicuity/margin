import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { resetStores } from '../../test/stores';
import { bindStackNavigation, layoutModeFor, useStack } from './stack';

describe('the phone layout', () => {
  let stop: () => void = () => undefined;
  beforeEach(() => {
    resetStores();
    useStack.setState({ screen: 'list' });
    stop = bindStackNavigation();
  });
  afterEach(() => stop());

  it('stacks the panels below 700 px: iPhone, iPad Slide Over', () => {
    expect(layoutModeFor(393)).toBe('stack');
    expect(layoutModeFor(699)).toBe('stack');
    expect(layoutModeFor(700)).toBe('columns');
    expect(layoutModeFor(1024)).toBe('columns');
  });

  it('opening a document shows it; closing the last one goes back to the list', () => {
    useEditor.setState({ activeId: 'Welcome.md' });
    expect(useStack.getState().screen).toBe('document');
    useEditor.setState({ activeId: null });
    expect(useStack.getState().screen).toBe('list');
  });

  it('choosing a place shows its documents', () => {
    useStack.getState().show('places');
    useLibrary.setState({ cwd: 'recents' });
    expect(useStack.getState().screen).toBe('list');
  });

  it('a folder change while reading a document doesn’t pull the document away', () => {
    useEditor.setState({ activeId: 'Welcome.md' });
    useLibrary.setState({ cwd: 'Research' });
    expect(useStack.getState().screen).toBe('document');
  });
});

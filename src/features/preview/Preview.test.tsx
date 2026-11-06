import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { setupWelcomeLibrary, WELCOME_ID } from '../document/testSetup';
import { Preview } from './Preview';

const SAMPLE = '# Title\n\nSome ~~x~~ text #draft\n\n- [ ] task';

describe('Preview', () => {
  beforeEach(async () => {
    await setupWelcomeLibrary();
    useEditor.setState((s) => ({ texts: { ...s.texts, [WELCOME_ID]: SAMPLE } }));
    useView.setState({ preview: true });
  });

  it('renders headings and strikethrough', () => {
    const { container } = render(<Preview />);
    const article = container.querySelector('[data-pv-article]') as HTMLElement;
    expect(article.querySelector('h1')?.textContent).toBe('Title');
    expect(article.querySelector('del')?.textContent).toBe('x');
  });

  it('flips the task when its checkbox is clicked', async () => {
    const { container } = render(<Preview />);
    const box = container.querySelector('input[type=checkbox][data-pos]') as HTMLInputElement;
    await act(async () => {
      fireEvent.click(box);
    });
    expect(useEditor.getState().texts[WELCOME_ID]).toContain('- [x] task');
  });

  it('sets the cwd when a hashtag is clicked', async () => {
    const { container } = render(<Preview />);
    await act(async () => {
      fireEvent.click(container.querySelector('a.hashtag') as HTMLElement);
    });
    expect(useLibrary.getState().cwd).toBe('tag:draft');
  });

  it('opens a wikilink target', async () => {
    useEditor.setState((s) => ({ texts: { ...s.texts, [WELCOME_ID]: 'See [[Earth]]' } }));
    const { container } = render(<Preview />);
    await act(async () => {
      fireEvent.click(container.querySelector('a.wikilink') as HTMLElement);
    });
    await waitFor(() => expect(useEditor.getState().activeId).toBe('Research/Earth.md'));
  });

  it('renders white pages with a page number in PDF mode', () => {
    useView.setState({ pkind: 'pdf' });
    const { container } = render(<Preview />);
    expect(container.querySelector('[data-pv-page]')).toBeInTheDocument();
    expect(container.textContent).toContain('1 of 1');
  });
});

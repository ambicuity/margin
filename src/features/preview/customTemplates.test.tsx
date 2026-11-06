import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportHtml } from '../../lib/export/html';
import { useSettings } from '../../stores/settings';
import { setupWelcomeLibrary } from '../document/testSetup';
import { activeCustomTemplate, useCustomTemplates } from './customTemplates';
import { Preview } from './Preview';

describe('custom templates in the preview and exports', () => {
  let backend: Awaited<ReturnType<typeof setupWelcomeLibrary>>;
  beforeEach(async () => {
    backend = await setupWelcomeLibrary();
    backend.templates.set('Look', { css: 'body { font-family: Avenir } h1 { color: rgb(1, 2, 3) }', html: '<main class="look">{{body}}</main>' });
    await useCustomTemplates.getState().load();
  });

  it('lists the library’s templates', () => {
    expect(useCustomTemplates.getState().names).toEqual(['Look']);
  });

  it('the preview applies the template, scoped to the document', async () => {
    act(() => useSettings.getState().set({ template: 'custom:Look' }));
    render(<Preview />);
    const style = await screen.findByTestId('custom-template-css');
    expect(style.textContent).toContain('.pv-article[data-custom-template] h1');
    expect(style.textContent).not.toMatch(/(^|[ }])body \{/);
    await waitFor(() => expect(document.querySelector('[data-pv-article]')).toHaveAttribute('data-custom-template'));
  });

  it('exported HTML uses the template’s CSS and its document shell', async () => {
    act(() => useSettings.getState().set({ template: 'custom:Look' }));
    const custom = await activeCustomTemplate();
    const html = exportHtml({ title: 'T', bodyHtml: '<h1>x</h1>', template: 'modern', custom });
    expect(html).toContain('<main class="look"><h1>x</h1></main>');
    expect(html).toContain('h1 { color: rgb(1, 2, 3) }');
  });

  it('a missing template falls back to the built-in look', async () => {
    act(() => useSettings.getState().set({ template: 'custom:Gone' }));
    expect(await activeCustomTemplate()).toBeNull();
    render(<Preview />);
    expect(screen.queryByTestId('custom-template-css')).toBeNull();
  });
});

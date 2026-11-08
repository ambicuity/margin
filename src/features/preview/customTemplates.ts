// The library's custom templates (.margin/templates/): names for the template
// menus, files loaded when a template is used, and Add Template….

import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { getBackend } from '../../lib/backend';
import type { TemplateFiles } from '../../lib/backend/types';
import { customName, scopeCss, templateValue } from '../../lib/export/customTemplate';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { t } from '../../i18n';

/** Where custom CSS applies: the preview and print articles, never the app. */
export const TEMPLATE_SCOPE = '.pv-article[data-custom-template]';

interface CustomTemplatesState {
  names: string[];
  files: Record<string, TemplateFiles | null>;
  /** Re-reads the template list (library loaded or switched). */
  load(): Promise<void>;
  /** Loads a template's files once; null when it is missing. */
  ensure(name: string): Promise<TemplateFiles | null>;
  /** Template ▸ Add Template…: pick a folder, copy it in, select it. */
  add(): Promise<void>;
}

export const useCustomTemplates = create<CustomTemplatesState>((set, get) => ({
  names: [],
  files: {},
  load: async () => {
    try {
      set({ names: await getBackend().listTemplates(), files: {} });
    } catch (error) {
      console.warn('Could not list templates', error);
    }
  },
  ensure: async (name) => {
    if (name in get().files) return get().files[name] ?? null;
    let files: TemplateFiles | null = null;
    try {
      files = await getBackend().readTemplate(name);
    } catch (error) {
      console.warn(`Template “${name}” is missing; using Modern`, error);
    }
    set({ files: { ...get().files, [name]: files } });
    return files;
  },
  add: async () => {
    const flash = useView.getState().flash;
    const folder = await getBackend().pickFolder('import');
    if (!folder) return;
    try {
      const name = await getBackend().importTemplate(folder);
      await get().load();
      useSettings.getState().set({ template: templateValue(name) });
      flash(t('Added the template “{name}”', { name }));
    } catch (error) {
      flash(error instanceof Error ? error.message : String(error));
    }
  },
}));

/** The active custom template's files, or null for a built-in or a missing one. */
export async function activeCustomTemplate(): Promise<TemplateFiles | null> {
  const name = customName(useSettings.getState().template);
  return name === null ? null : useCustomTemplates.getState().ensure(name);
}

/** Scoped CSS for the preview and print articles. */
export const scopedTemplateCss = (files: TemplateFiles | null): string => (files ? scopeCss(files.css, TEMPLATE_SCOPE) : '');

/** The preview's scoped CSS for the active template ('' for a built-in). */
export function useCustomTemplateCss(): string {
  const name = useSettings((s) => customName(s.template));
  const files = useCustomTemplates((s) => (name === null ? null : s.files[name]));
  useEffect(() => {
    if (name !== null) void useCustomTemplates.getState().ensure(name);
  }, [name]);
  return useMemo(() => scopedTemplateCss(files ?? null), [files]);
}

/** Keeps the template list in step with the library folder (call once, in App). */
export function useCustomTemplatesSync(): void {
  const root = useLibrary((s) => s.root);
  useEffect(() => {
    if (root) void useCustomTemplates.getState().load();
  }, [root]);
}

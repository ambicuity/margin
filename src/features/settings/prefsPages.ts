// Pages inside the Settings sheet on a phone (iOS Settings: a choice row opens a
// page listing its options). SettingsPanel owns the open page and the slot it
// shows in; a ChoiceRow renders its page into that slot while it is open, so
// the page reads the same live setting as the row.
import { createContext, useContext } from 'react';

export interface PrefsPages {
  /** The open page's id, or null on the main page. */
  openId: string | null;
  open(id: string, title: string): void;
  /** Where an open page renders (in the sheet, in place of the main page). */
  slot: HTMLElement | null;
}

export const PrefsPagesContext = createContext<PrefsPages | null>(null);

/** The sheet's pages, where there are any (the phone's Settings sheet); null elsewhere. */
export const usePrefsPages = (): PrefsPages | null => useContext(PrefsPagesContext);

/** The id a choice row's button carries, so Back can return focus to it. */
export const choiceRowId = (id: string): string => `prefs-choice-${id}`;

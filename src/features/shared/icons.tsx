// Inline SVG icons ported verbatim from the prototype (Margin v2.dc.html).
// Every icon is decorative (`aria-hidden`); the surrounding control carries the label.

import type { SVGProps } from 'react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'>;

const base = (props: IconProps): IconProps => ({ 'aria-hidden': true, focusable: false, ...props });

export const SidebarIcon = (props: IconProps) => (
  <svg width="18" height="15" viewBox="0 0 18 15" {...base(props)}>
    <rect x="0.8" y="0.8" width="16.4" height="13.4" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <line x1="6.6" y1="1" x2="6.6" y2="14" stroke="currentColor" strokeWidth="1.5" />
    <line x1="2.9" y1="4" x2="4.6" y2="4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    <line x1="2.9" y1="6.4" x2="4.6" y2="6.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    <line x1="2.9" y1="8.8" x2="4.6" y2="8.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

export const MacIcon = (props: IconProps) => (
  <svg width="18.1" height="12.3" viewBox="0 0 19 13" {...base(props)}>
    <rect x="3" y="0.75" width="13" height="8.6" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <path d="M0.8 11.6h17.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const DocumentsIcon = (props: IconProps) => (
  <svg width="12.3" height="14.3" viewBox="0 0 13 15" {...base(props)}>
    <path d="M2.4 0.75h5.1l3.7 3.7v8.3a1.5 1.5 0 0 1-1.5 1.5H2.4a1.5 1.5 0 0 1-1.5-1.5V2.25a1.5 1.5 0 0 1 1.5-1.5z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    <line x1="3.6" y1="7.6" x2="8.4" y2="7.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <line x1="3.6" y1="10.2" x2="8.4" y2="10.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const DesktopIcon = (props: IconProps) => (
  <svg width="16.1" height="14.3" viewBox="0 0 17 15" {...base(props)}>
    <rect x="0.75" y="0.75" width="15.5" height="10" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <path d="M6.5 11v2.4M10.5 11v2.4M5 13.8h7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const FolderIcon = (props: IconProps) => (
  <svg width="16" height="13" viewBox="0 0 16 13" {...base(props)}>
    <path d="M0.5 2.3A1.8 1.8 0 0 1 2.3 0.5h3.6c.5 0 .9.2 1.2.5l1 1.1h5.6a1.8 1.8 0 0 1 1.8 1.8v7.3a1.8 1.8 0 0 1-1.8 1.8H2.3A1.8 1.8 0 0 1 .5 11.2z" fill="currentColor" />
    <path d="M0.5 4.4h15" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
  </svg>
);

/** A folder outline with a magnifier: a saved search. */
export const SmartFolderIcon = (props: IconProps) => (
  <svg width="16" height="13" viewBox="0 0 16 13" {...base(props)}>
    <path d="M0.8 2.3A1.5 1.5 0 0 1 2.3 0.8h3.5c.4 0 .7.1 1 .4l1 1.1h5.9a1.5 1.5 0 0 1 1.5 1.5v7.4a1.5 1.5 0 0 1-1.5 1.5H2.3a1.5 1.5 0 0 1-1.5-1.5z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    <circle cx="7.4" cy="6.9" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <path d="M8.9 8.4l1.9 1.9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const FileIcon = (props: IconProps) => (
  <svg width="11" height="13.8" viewBox="0 0 12 15" {...base(props)}>
    <path d="M2.4 0.75h5.1l3.7 3.7v8.3a1.5 1.5 0 0 1-1.5 1.5H2.4a1.5 1.5 0 0 1-1.5-1.5V2.25a1.5 1.5 0 0 1 1.5-1.5z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M7.3 0.9v2.5c0 .6.5 1.1 1.1 1.1h2.6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);

export const ClockIcon = (props: IconProps) => (
  <svg width="14.3" height="14.3" viewBox="0 0 15 15" {...base(props)}>
    <circle cx="7.5" cy="7.5" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <polyline points="7.5,3.8 7.5,7.5 10.1,9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const TrashIcon = (props: IconProps) => (
  <svg width="13" height="14" viewBox="0 0 13 14" {...base(props)}>
    <path d="M1 3h11M4.5 3V1.8c0-.5.4-.8.8-.8h2.4c.5 0 .8.4.8.8V3M2.3 3l.7 9.2c.1.7.6 1.3 1.4 1.3h4.2c.8 0 1.3-.6 1.4-1.3L10.7 3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronLeftIcon = (props: IconProps) => (
  <svg width="6.9" height="12" viewBox="0 0 8 14" {...base(props)}>
    <polyline points="6.6,1.4 1.6,7 6.6,12.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The mark beside the chosen option in an iOS list (checkmark). */
export const CheckIcon = (props: IconProps) => (
  <svg width="15" height="12" viewBox="0 0 15 12" {...base(props)}>
    <polyline points="1.5,6.5 5.5,10.5 13.5,1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronRightIcon = (props: IconProps) => (
  <svg width="6.3" height="9.9" viewBox="0 0 7 11" {...base(props)}>
    <polyline points="1.4,1.2 5.4,5.5 1.4,9.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronDownIcon = (props: IconProps) => (
  <svg width="9" height="5.4" viewBox="0 0 10 6" {...base(props)}>
    <polyline points="1.2,1.2 5,4.8 8.8,1.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** New document on the phone (iOS's compose symbol: a pencil over a square). */
export const ComposeIcon = (props: IconProps) => (
  <svg width="21" height="21" viewBox="0 0 24 24" {...base(props)}>
    <path d="M11 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5V13"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M18.4 3.6a1.9 1.9 0 0 1 2.7 2.7L12.6 14.8 9 15.6l.8-3.6z"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
  </svg>
);

export const PlusIcon = (props: IconProps) => (
  <svg width="12.9" height="12.9" viewBox="0 0 14 14" {...base(props)}>
    <line x1="7" y1="1.2" x2="7" y2="12.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <line x1="1.2" y1="7" x2="12.8" y2="7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export const FilterIcon = (props: IconProps) => (
  <svg width="14" height="14" viewBox="0 0 14 14" {...base(props)}>
    <circle cx="7" cy="7" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <line x1="3.9" y1="5" x2="10.1" y2="5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <line x1="4.9" y1="7.2" x2="9.1" y2="7.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <line x1="6" y1="9.4" x2="8" y2="9.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

/** Settings (Feather "settings", MIT): the phone's way to Settings, which the Mac reaches with ⌘,. */
export const GearIcon = (props: IconProps) => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...base(props)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

/** More (⋯): the phone's way to the command palette. */
export const MoreIcon = (props: IconProps) => (
  <svg width="19" height="19" viewBox="0 0 24 24" {...base(props)}>
    <circle cx="5" cy="12" r="1.9" fill="currentColor" />
    <circle cx="12" cy="12" r="1.9" fill="currentColor" />
    <circle cx="19" cy="12" r="1.9" fill="currentColor" />
  </svg>
);

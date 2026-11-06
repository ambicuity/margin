// Inline SVG glyphs copied from the prototype header and status bar.

export const ChevronLeft = () => (
  <svg width="6.9" height="12" viewBox="0 0 8 14" aria-hidden="true">
    <polyline points="6.6,1.4 1.6,7 6.6,12.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronRight = () => (
  <svg width="6.9" height="12" viewBox="0 0 8 14" aria-hidden="true">
    <polyline points="1.4,1.4 6.4,7 1.4,12.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronDown = () => (
  <svg width="9" height="5.4" viewBox="0 0 10 6" aria-hidden="true">
    <polyline points="1.2,1.2 5,4.8 8.8,1.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronUpDown = () => (
  <svg width="7.6" height="11.4" viewBox="0 0 8 12" aria-hidden="true">
    <polyline points="1.4,4.4 4,1.6 6.6,4.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <polyline points="1.4,7.6 4,10.4 6.6,7.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const DocIcon = () => (
  <svg width="9.5" height="12" viewBox="0 0 11 14" aria-hidden="true">
    <path d="M2 0h4.9c.4 0 .8.2 1.1.5l2.5 2.5c.3.3.5.7.5 1.1V12.5c0 .8-.7 1.5-1.5 1.5H2C1.2 14 .5 13.3.5 12.5v-11C.5.7 1.2 0 2 0z" fill="currentColor" />
    <path d="M6.6.2v2.9c0 .6.5 1.1 1.1 1.1h2.9" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="1" />
  </svg>
);

export const LinesIcon = () => (
  <svg width="15" height="13.2" viewBox="0 0 16 14" aria-hidden="true">
    <line x1="1.2" y1="1.5" x2="14.8" y2="1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="1.2" y1="5.2" x2="10.2" y2="5.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="1.2" y1="8.9" x2="14.8" y2="8.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="1.2" y1="12.6" x2="8.2" y2="12.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const ShareIcon = () => (
  <svg width="13.2" height="16" viewBox="0 0 14 17" aria-hidden="true">
    <path d="M4.6 6.6H3.2A1.7 1.7 0 0 0 1.5 8.3v5.8a1.7 1.7 0 0 0 1.7 1.7h7.6a1.7 1.7 0 0 0 1.7-1.7V8.3a1.7 1.7 0 0 0-1.7-1.7H9.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="7" y1="10.4" x2="7" y2="1.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <polyline points="4.3,4 7,1.3 9.7,4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const SearchIcon = () => (
  <svg width="13.8" height="13.8" viewBox="0 0 15 15" aria-hidden="true">
    <circle cx="6.3" cy="6.3" r="5.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
    <line x1="10.1" y1="10.1" x2="13.8" y2="13.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const PlayIcon = () => (
  <svg width="11" height="12" viewBox="0 0 12 13" aria-hidden="true">
    <path d="M2 1.7v9.6c0 .9 1 1.4 1.7 1l8-4.8c.7-.4.7-1.5 0-1.9l-8-4.8C3 .4 2 .9 2 1.7z" fill="currentColor" />
  </svg>
);

export const FolderIcon = () => (
  <svg width="16" height="13" viewBox="0 0 16 13" aria-hidden="true" style={{ color: 'oklch(0.7 0.13 240)' }}>
    <path d="M0.5 2.3A1.8 1.8 0 0 1 2.3 0.5h3.6c.5 0 .9.2 1.2.5l1 1.1h5.6a1.8 1.8 0 0 1 1.8 1.8v7.3a1.8 1.8 0 0 1-1.8 1.8H2.3A1.8 1.8 0 0 1 .5 11.2z" fill="currentColor" />
    <path d="M0.5 4.4h15" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
  </svg>
);

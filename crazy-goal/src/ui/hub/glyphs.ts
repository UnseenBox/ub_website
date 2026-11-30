/**
 * The hub's icons: 24 by 24 line drawings in the current colour, no fill. Drawn in code, so no picture is loaded.
 */
const svg = (body: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const GLYPH: Readonly<Record<'play' | 'map' | 'bolt' | 'calendar' | 'list' | 'shirt' | 'gear' | 'coin' | 'lock' | 'check' | 'ticket' | 'trophy' | 'swords', string>> = {
  play: svg('<path d="M8 5l11 7-11 7z"/>'),
  map: svg('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>'),
  bolt: svg('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  shirt: svg('<path d="M8 3L3 6l2 5 3-1v11h8V10l3 1 2-5-5-3c-1 2-7 2-8 0z"/>'),
  // A cog with eight teeth and its axle hole.
  gear: svg(
    '<path d="M9.71 4.13L10.19 1.15L13.81 1.15L14.29 4.13L15.95 4.81L18.4 3.05L20.95 5.6L19.19 8.05L19.87 9.71L22.85 10.19L22.85 13.81L19.87 14.29L19.19 15.95L20.95 18.4L18.4 20.95L15.95 19.19L14.29 19.87L13.81 22.85L10.19 22.85L9.71 19.87L8.05 19.19L5.6 20.95L3.05 18.4L4.81 15.95L4.13 14.29L1.15 13.81L1.15 10.19L4.13 9.71L4.81 8.05L3.05 5.6L5.6 3.05L8.05 4.81Z"/><circle cx="12" cy="12" r="3.6"/>',
  ),
  coin: svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  check: svg('<path d="M5 12l5 5 9-10"/>'),
  ticket: svg('<path d="M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 0 0-4V5H3z"/><path d="M14 5v3M14 11v2M14 16v3"/>'),
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M10 14h4v3h-4zM8 20h8"/>'),
  swords: svg('<path d="M5 19L19 5M14 5h5v5M5 5l14 14M9 19H5v-4"/>'),
};

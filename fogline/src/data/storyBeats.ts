// Juniper's story between battles: the opening and the five moments that follow her trail.
// Each beat plays once, after the first win of its mission (the intro before the first battle).
// A beat is a comic book: each frame is a page of one to three panels cut from a painted picture
// (catArt), with a caption and a sound word in the panel. The camera pans across the panels.

export type BeatId = 'intro' | 'bell' | 'collar' | 'empty_cage' | 'meow' | 'reunion';

/** Where the camera looks on a frame: the middle of the view as a fraction of the picture, and the zoom. */
export interface Shot {
  x: number;
  y: number;
  zoom: number;
}

/** One panel of a storyboarded page: its own picture and shot, and what is said or shouted in it. */
export interface PanelDef {
  key: string;
  shot: Shot;
  /** A speech bubble from someone in the cast (at most 60 characters). */
  bubble?: { who: string; text: string };
}

export interface BeatFrame {
  key: string;
  seconds: number;
  from: Shot;
  to: Shot;
  /** Played as the page's first panel appears. */
  sound?: string;
  title?: string;
  /** The comic page's panels, one to three. */
  panels: 1 | 2 | 3;
  /** The caption under the panels (at most 60 characters). */
  caption: string;
  /** The sound word drawn in a comic burst over the panel (e.g. "PURRRR"). */
  word?: string;
  /** What each panel shows, in reading order. Without it the page's picture is cut by its camera. */
  storyboard?: PanelDef[];
}

/** What the intro scene plays and where it goes after. */
export interface IntroData {
  beat: BeatId;
  then: { scene: string; data?: object };
}

const shot = (x: number, y: number, zoom: number): Shot => ({ x, y, zoom });
const pane = (key: string, x: number, y: number, zoom: number, bubble?: PanelDef['bubble']): PanelDef => ({ key, shot: shot(x, y, zoom), bubble });

export const BEATS: Record<BeatId, BeatFrame[]> = {
  intro: [
    { key: 'intro_1', seconds: 5, from: shot(0.5, 0.5, 1.0), to: shot(0.55, 0.52, 1.12), sound: 'purr', panels: 2, caption: 'Rain on the Fogline. Juniper purred on the sandbags.', word: 'PURRRR', storyboard: [pane('intro_6', 0.5, 0.58, 1.0), pane('intro_1', 0.52, 0.7, 1.25, { who: 'HALE', text: 'Warden, the fog is moving. Stay sharp.' })] },
    { key: 'intro_2', seconds: 4, from: shot(0.5, 0.45, 1.05), to: shot(0.5, 0.42, 1.3), sound: 'hiss', panels: 2, caption: 'Then her fur stood up. Something was out there.', word: 'HSSSS', storyboard: [pane('intro_2', 0.5, 0.42, 1.5), pane('intro_3', 0.5, 0.7, 1.05)] },
    { key: 'intro_3', seconds: 6, from: shot(0.35, 0.5, 1.2), to: shot(0.65, 0.5, 1.2), sound: 'siren', panels: 3, caption: 'The fog rolled in. Farm by farm, the cats went quiet.', word: 'WHOOP!', storyboard: [pane('intro_3', 0.5, 0.5, 1.0), pane('intro_3', 0.28, 0.8, 2.0), pane('intro_3', 0.74, 0.8, 2.0)] },
    { key: 'intro_4', seconds: 6, from: shot(0.45, 0.5, 1.25), to: shot(0.55, 0.55, 1.05), sound: 'bell', panels: 3, caption: 'A claw from the fog. A rusted cage. Her bell, ringing.', word: 'DING!', storyboard: [pane('intro_4', 0.35, 0.58, 1.0), pane('intro_4', 0.72, 0.32, 1.9), pane('intro_2', 0.5, 0.5, 1.0)] },
    { key: 'intro_5', seconds: 3, from: shot(0.5, 0.5, 1.15), to: shot(0.5, 0.55, 1.35), sound: 'reload_m4', panels: 2, caption: 'Warden grabbed the rifle.', word: 'CHK-CHK!', storyboard: [pane('intro_5', 0.45, 0.68, 1.3), pane('intro_5', 0.82, 0.6, 1.9, { who: 'HALE', text: 'A cage in the field. Bring them home.' })] },
    { key: 'intro_6', seconds: 4, from: shot(0.5, 0.55, 1.1), to: shot(0.5, 0.5, 1.0), sound: 'wave_start', title: 'FOGLINE', panels: 1, caption: 'Bring them home. Every one.', word: 'BOOM', storyboard: [pane('intro_6', 0.5, 0.55, 1.1)] },
  ],
  bell: [
    { key: 'beat_bell', seconds: 4, from: shot(0.5, 0.5, 1.0), to: shot(0.55, 0.5, 1.1), sound: 'wind_gust', panels: 2, caption: 'Dawn on the north road.', word: 'WHOOSH' },
    { key: 'beat_bell', seconds: 4, from: shot(0.6, 0.45, 1.4), to: shot(0.65, 0.42, 1.7), sound: 'bell', panels: 2, caption: 'A small brass bell, glinting in the grass.', word: 'DING' },
    { key: 'beat_bell', seconds: 4, from: shot(0.66, 0.42, 2.0), to: shot(0.66, 0.42, 2.3), sound: 'bell', panels: 1, caption: 'Juniper\'s bell. She is out there.', word: 'DING!' },
  ],
  collar: [
    { key: 'beat_collar', seconds: 4, from: shot(0.4, 0.5, 1.0), to: shot(0.5, 0.5, 1.1), sound: 'cage_open', panels: 2, caption: 'The lock was broken from the inside.', word: 'CLANG!' },
    { key: 'beat_collar', seconds: 4, from: shot(0.5, 0.5, 1.4), to: shot(0.52, 0.48, 1.7), sound: 'bell', panels: 3, caption: 'Her red collar, hooked on the bars.', word: 'DING' },
    { key: 'beat_collar', seconds: 4, from: shot(0.52, 0.48, 2.0), to: shot(0.52, 0.48, 2.2), sound: 'meow', panels: 1, caption: 'Still warm. Someone took her this way.', word: 'MEOW!' },
  ],
  empty_cage: [
    { key: 'beat_empty_cage', seconds: 4, from: shot(0.3, 0.5, 1.2), to: shot(0.6, 0.5, 1.2), sound: 'meow', panels: 3, caption: 'A cage hall full of open doors.', word: 'MEOW!' },
    { key: 'beat_empty_cage', seconds: 4, from: shot(0.6, 0.5, 1.5), to: shot(0.65, 0.5, 1.8), sound: 'cage_open', panels: 2, caption: 'One cage still tagged red. Empty.', word: 'CLANG!' },
    { key: 'beat_empty_cage', seconds: 4, from: shot(0.66, 0.5, 2.1), to: shot(0.66, 0.5, 2.3), sound: 'wind_gust', panels: 1, caption: 'The fog took her toward the coast.', word: 'WHOOSH' },
  ],
  meow: [
    { key: 'beat_meow', seconds: 4, from: shot(0.5, 0.5, 1.0), to: shot(0.45, 0.5, 1.15), sound: 'radio', panels: 2, caption: 'The lighthouse radio. Static, then a voice.', word: 'KRSSHH' },
    { key: 'beat_meow', seconds: 4, from: shot(0.4, 0.55, 1.5), to: shot(0.4, 0.55, 1.8), sound: 'meow', panels: 2, caption: 'A ghost ship, lights out. Cats in its holds.', word: 'MEOW!' },
    { key: 'beat_meow', seconds: 4, from: shot(0.75, 0.4, 1.6), to: shot(0.8, 0.4, 1.9), sound: 'wind_gust', panels: 3, caption: 'Hale: Warden, pack your rifle.', word: 'WHOOSH' },
  ],
  reunion: [
    { key: 'beat_reunion_1', seconds: 4, from: shot(0.5, 0.5, 1.0), to: shot(0.5, 0.48, 1.25), sound: 'meow', panels: 2, caption: 'The last cage, high on the mountain pass.', word: 'MEOW!' },
    { key: 'beat_reunion_2', seconds: 4, from: shot(0.5, 0.5, 1.2), to: shot(0.5, 0.5, 1.05), sound: 'bell', panels: 2, caption: 'The door swings open.', word: 'CLANG!' },
    { key: 'beat_reunion_3', seconds: 5, from: shot(0.5, 0.55, 1.15), to: shot(0.5, 0.5, 1.0), sound: 'purr', panels: 3, caption: 'Home. Every cat is free.', word: 'PURRRR' },
  ],
};

/** The mission whose first win plays each story beat. */
export const BEAT_AFTER: Record<string, BeatId> = {
  a1m9: 'bell', a2m7: 'collar', a3m9: 'empty_cage', a4m5: 'meow', a5m8: 'reunion',
};

export function beatAfter(missionId: string): BeatId | null {
  return BEAT_AFTER[missionId] ?? null;
}

/** How long a beat plays, seconds. */
export function beatSeconds(id: BeatId): number {
  return BEATS[id].reduce((n, f) => n + f.seconds, 0);
}

/**
 * Where to put a picture (its middle and scale) so the shot's point sits in the middle of the
 * view at the shot's zoom. The pan is held back so the picture's edge never comes into view.
 */
export function shotTransform(s: Shot, picW: number, picH: number, viewW: number, viewH: number): { x: number; y: number; scale: number } {
  const scale = Math.max(viewW / picW, viewH / picH) * Math.max(1, s.zoom);
  const roomX = (picW * scale - viewW) / 2;
  const roomY = (picH * scale - viewH) / 2;
  const clamp = (v: number, room: number): number => Math.max(-room, Math.min(room, v));
  return {
    x: viewW / 2 + clamp((0.5 - s.x) * picW * scale, roomX),
    y: viewH / 2 + clamp((0.5 - s.y) * picH * scale, roomY),
    scale,
  };
}

/** The shot for panel `i` of a page of `n` panels: the page's camera sweeps from `from` to `to`. */
export function panelShot(f: BeatFrame, i: number): Shot {
  if (f.panels === 1) return f.from;
  const t = i / (f.panels - 1);
  return { x: f.from.x + (f.to.x - f.from.x) * t, y: f.from.y + (f.to.y - f.from.y) * t, zoom: f.from.zoom + (f.to.zoom - f.from.zoom) * t };
}

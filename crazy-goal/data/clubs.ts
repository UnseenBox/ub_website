/**
 * The clubs of the matchday game: yours (BOLA FC, yellow and green) and ten fictional opponents, each in a kit
 * that cannot be mistaken for yours or lost against the grass (see src/levels/clubs.test.ts).
 */

export type ClubId =
  | 'kora'
  | 'derb-lions'
  | 'souk-stars'
  | 'medina-united'
  | 'port-sharks'
  | 'atlas-city'
  | 'riverside'
  | 'corniche'
  | 'oasis-rovers'
  | 'north-star'
  | 'desert-eagles'
  | 'red-falcons'
  | 'blue-waves'
  | 'sun-tigers'
  | 'night-wolves';

/** What a footballer wears. */
export interface Kit {
  shirt: string;
  /** Shoulder stripes, collar, cuffs and socks. */
  trim: string;
  shorts: string;
  /** The number on the shirt. */
  number: string;
}

export const CLUBS: Readonly<Record<ClubId, { name: string; kit: Kit }>> = {
  kora: { name: 'BOLA FC', kit: { shirt: '#FFD21F', trim: '#1E9E4A', shorts: '#1E9E4A', number: '#0A4A22' } },
  'derb-lions': { name: 'DERB LIONS', kit: { shirt: '#C8102E', trim: '#FFFFFF', shorts: '#FFFFFF', number: '#FFFFFF' } },
  'souk-stars': { name: 'SOUK STARS', kit: { shirt: '#2B59C3', trim: '#FFD54A', shorts: '#FFFFFF', number: '#FFFFFF' } },
  'medina-united': { name: 'MEDINA UNITED', kit: { shirt: '#7B2CBF', trim: '#FFFFFF', shorts: '#2E0F52', number: '#FFFFFF' } },
  'port-sharks': { name: 'PORT SHARKS', kit: { shirt: '#00B8C4', trim: '#04293A', shorts: '#04293A', number: '#04293A' } },
  'atlas-city': { name: 'ATLAS CITY', kit: { shirt: '#5BC0EB', trim: '#FFFFFF', shorts: '#0B2545', number: '#0B2545' } },
  riverside: { name: 'RIVERSIDE', kit: { shirt: '#111111', trim: '#FFFFFF', shorts: '#FFFFFF', number: '#FFFFFF' } },
  corniche: { name: 'CORNICHE FC', kit: { shirt: '#F25C05', trim: '#14213D', shorts: '#14213D', number: '#14213D' } },
  'oasis-rovers': { name: 'OASIS ROVERS', kit: { shirt: '#001F12', trim: '#F4D58D', shorts: '#F5F5F0', number: '#FFFFFF' } },
  'north-star': { name: 'NORTH STAR', kit: { shirt: '#0A1440', trim: '#FFD54A', shorts: '#F2F4FA', number: '#FFFFFF' } },
  'desert-eagles': { name: 'DESERT EAGLES', kit: { shirt: '#A67C3A', trim: '#6F4518', shorts: '#6F4518', number: '#231103' } },
  'red-falcons': { name: 'RED FALCONS', kit: { shirt: '#B5121B', trim: '#FFFFFF', shorts: '#FFFFFF', number: '#FFFFFF' } },
  'blue-waves': { name: 'BLUE WAVES', kit: { shirt: '#1D4ED8', trim: '#FFFFFF', shorts: '#1D4ED8', number: '#FFFFFF' } },
  'sun-tigers': { name: 'SUN TIGERS', kit: { shirt: '#EA580C', trim: '#111111', shorts: '#111111', number: '#111111' } },
  'night-wolves': { name: 'NIGHT WOLVES', kit: { shirt: '#111827', trim: '#9CA3AF', shorts: '#111827', number: '#FFFFFF' } },
};

/** The ten clubs of GOAL RUSH, MATCHDAY and the first career stages. Yours is not among them. */
export const OPPONENTS: readonly ClubId[] = ['derb-lions', 'souk-stars', 'medina-united', 'port-sharks', 'atlas-city', 'riverside', 'corniche', 'oasis-rovers', 'north-star', 'desert-eagles'];

/** The national sides of stages 4 and 5. */
export const NATIONS: readonly ClubId[] = ['red-falcons', 'blue-waves', 'sun-tigers', 'night-wolves'];

/** Your goalkeeper. */
export const HOME_KEEPER: Kit = { shirt: '#D9DDE2', trim: '#2F3642', shorts: '#2F3642', number: '#14213D' };
/** Theirs: the one in the goal you attack. */
export const AWAY_KEEPER: Kit = { shirt: '#FF5D8F', trim: '#FFFFFF', shorts: '#33122A', number: '#2A0716' };

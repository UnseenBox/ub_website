/**
 * The clubs of the matchday game: yours (KORA FC, yellow and green) and ten fictional opponents, each in a kit
 * that cannot be mistaken for yours or lost against the grass (see src/levels/clubs.test.ts).
 */

export type ClubId = 'kora' | 'derb-lions' | 'souk-stars' | 'medina-united' | 'port-sharks' | 'atlas-city' | 'riverside' | 'corniche' | 'oasis-rovers' | 'north-star' | 'desert-eagles';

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
  kora: { name: 'KORA FC', kit: { shirt: '#FFD21F', trim: '#1E9E4A', shorts: '#1E9E4A', number: '#0A4A22' } },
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
};

/** Every club but yours. */
export const OPPONENTS: readonly ClubId[] = (Object.keys(CLUBS) as ClubId[]).filter((id) => id !== 'kora');

/** Your goalkeeper. */
export const HOME_KEEPER: Kit = { shirt: '#D9DDE2', trim: '#2F3642', shorts: '#2F3642', number: '#14213D' };
/** Theirs: the one in the goal you attack. */
export const AWAY_KEEPER: Kit = { shirt: '#FF5D8F', trim: '#FFFFFF', shorts: '#33122A', number: '#2A0716' };

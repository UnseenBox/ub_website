import type { Stage, Theme, Tier, Venue } from '../src/levels/LevelDefinition';
import { CLUBS, NATIONS, OPPONENTS, type ClubId, type Kit } from './clubs';

export type { Stage, Venue };

/**
 * THE DREAM: the five stages of the career, from the neighbourhood to the World Final. Each stage has its venue,
 * its pitch tier and look, the title the player has while playing it, the ticket to reach it, the reward for its
 * boss, the line its story card shows, your team's kit, and the clubs it is played against.
 */
export interface StageDef {
  stage: Stage;
  name: string;
  /** The player's title while playing the stage. */
  title: string;
  venue: Venue;
  tier: Tier;
  theme: Theme;
  /** How many chances the stage has, the boss included. */
  chances: number;
  /** The ticket that takes the player into the stage; null for the first. */
  ticket: { name: string; price: number } | null;
  /** Coins paid the first time the stage's boss is scored. */
  reward: number;
  /** The line on the story card; null when the stage has none. */
  story: string | null;
  /** Your team's kit in the stage. */
  kit: Kit;
  /** The clubs the stage's chances are played against. */
  rivals: readonly ClubId[];
}

const NEIGHBOURHOOD_RIVALS: readonly ClubId[] = ['corniche', 'derb-lions', 'medina-united', 'port-sharks', 'souk-stars'];
const DIRT_RIVALS: readonly ClubId[] = ['atlas-city', 'derb-lions', 'north-star', 'oasis-rovers', 'riverside'];

export const STAGES: readonly StageDef[] = [
  {
    stage: 1,
    name: 'THE NEIGHBOURHOOD',
    title: 'STREET KID',
    venue: 'street',
    tier: 1,
    theme: 'street',
    chances: 12,
    ticket: null,
    reward: 150,
    story: null,
    kit: { shirt: '#94A3B8', trim: '#1E293B', shorts: '#1D4ED8', number: '#1E293B' },
    rivals: NEIGHBOURHOOD_RIVALS,
  },
  {
    stage: 2,
    name: 'THE DIRT PITCH',
    title: 'SUNDAY LEAGUER',
    venue: 'dirt',
    tier: 2,
    theme: 'clay',
    chances: 12,
    ticket: { name: 'BUS TICKET', price: 150 },
    reward: 250,
    story: 'THE LOCAL CLUB SAW YOU PLAY. YOUR FIRST REAL TEAM IS WAITING ON THE DIRT PITCH.',
    kit: { shirt: '#7C3AED', trim: '#FFFFFF', shorts: '#1B2540', number: '#FFFFFF' },
    rivals: DIRT_RIVALS,
  },
  {
    stage: 3,
    name: 'THE CITY STADIUM',
    title: 'KORA FC PRO',
    venue: 'stadium',
    tier: 3,
    theme: 'stadium',
    chances: 10,
    ticket: { name: 'TRAIN TICKET', price: 300 },
    reward: 350,
    story: 'KORA FC SIGNED YOU. THE CITY STADIUM, THE CROWD, YOUR NAME ON THE SHIRT.',
    kit: CLUBS.kora.kit,
    rivals: OPPONENTS,
  },
  {
    stage: 4,
    name: 'THE NATIONAL TEAM',
    title: 'NATIONAL STAR',
    venue: 'arena',
    tier: 4,
    theme: 'night',
    chances: 10,
    ticket: { name: 'PLANE TICKET', price: 450 },
    reward: 500,
    story: 'THE NATIONAL COACH CALLED. PULL ON THE NATIONAL SHIRT.',
    kit: { shirt: '#FFFFFF', trim: '#1E9E4A', shorts: '#1E9E4A', number: '#0A6B2E' },
    rivals: NATIONS,
  },
  {
    stage: 5,
    name: 'THE WORLD FINAL',
    title: 'NATIONAL CAPTAIN',
    venue: 'final',
    tier: 5,
    theme: 'sunset',
    chances: 10,
    ticket: { name: 'FLIGHT TO THE FINAL', price: 600 },
    reward: 1000,
    story: 'ONE TOURNAMENT LEFT. BRING THE CUP HOME.',
    kit: { shirt: '#FFFFFF', trim: '#FFD21F', shorts: '#1E9E4A', number: '#0A6B2E' },
    rivals: NATIONS,
  },
];

export const stageDef = (stage: Stage): StageDef => STAGES[stage - 1];

/** The title after the World Final. */
export const CHAMPION_TITLE = 'WORLD CHAMPION';

/** Your team's kit on a chance of this stage; KORA FC yellow outside the career (GOAL RUSH, MATCHDAY, duels). */
export const teamKit = (stage: Stage | undefined): Kit => (stage === undefined ? CLUBS.kora.kit : stageDef(stage).kit);

/** The index of the first chance of a stage, counted from the first chance of the career (0). */
export const stageStart = (stage: Stage): number => STAGES.slice(0, stage - 1).reduce((n, s) => n + s.chances, 0);

/** The stage a chance belongs to, from its index in the campaign. */
export function stageOfIndex(index: number): Stage {
  for (let s = 5 as Stage; s > 1; s = (s - 1) as Stage) if (index >= stageStart(s)) return s;
  return 1;
}

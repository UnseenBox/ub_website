import { CHAMPION_TITLE, STAGES, stageDef, stageOfIndex, stageStart, type Stage } from '../../data/career';
import type { ProgressLevel, ProgressSave } from './Progression';

/**
 * THE DREAM's career rules, with no screen in sight: where the stages are, which tickets are owned or for sale, what the
 * player does next, the road the hub draws, and the title the player has.
 */

/** The stage a chance (by its index in the campaign) belongs to. */
export const stageOf = stageOfIndex;

/** The stage's boss goal has been scored, or the boss was skipped. */
export function stageCleared(save: ProgressSave, levels: readonly ProgressLevel[], stage: Stage): boolean {
  const boss = levels[stageStart(stage) + stageDef(stage).chances - 1];
  if (!boss) return false;
  const rec = save.levels[boss.id];
  return (rec?.goals ?? 0) > 0 || rec?.skipped === true;
}

export type TicketState = 'owned' | 'buy' | 'locked';

/** Stage 1 is owned from the start. A later stage's ticket can be bought once the stage before is cleared. */
export function ticketState(save: ProgressSave, levels: readonly ProgressLevel[], stage: Stage): TicketState {
  if (stage === 1 || (save.tickets ?? []).includes(stage)) return 'owned';
  return stageCleared(save, levels, (stage - 1) as Stage) ? 'buy' : 'locked';
}

/** Buys a stage's ticket for its price. False when it is owned, not yet for sale, or the coins are short. */
export function buyTicket(save: ProgressSave & { coins: number; tickets: number[] }, levels: readonly ProgressLevel[], stage: Stage): boolean {
  const ticket = stageDef(stage).ticket;
  if (!ticket || ticketState(save, levels, stage) !== 'buy' || save.coins < ticket.price) return false;
  save.coins -= ticket.price;
  save.tickets.push(stage);
  return true;
}

export type CareerNext = { kind: 'play'; index: number } | { kind: 'travel'; stage: Stage; ticket: string; price: number };

/** What the main button does: travel when the stage is cleared and the next ticket is for sale, otherwise play on. */
export function careerNext(save: ProgressSave, levels: readonly ProgressLevel[], furthest: number): CareerNext {
  const current = stageOfIndex(furthest);
  if (current < 5 && stageCleared(save, levels, current)) {
    const next = (current + 1) as Stage;
    if (ticketState(save, levels, next) === 'buy') {
      const ticket = stageDef(next).ticket!;
      return { kind: 'travel', stage: next, ticket: ticket.name, price: ticket.price };
    }
  }
  return { kind: 'play', index: furthest };
}

export type RoadState = 'done' | 'current' | 'next' | 'locked';

/** The five stages as the dream road shows them: done, the one being played, the next to travel to, and the rest locked. */
export function dreamRoad(save: ProgressSave, levels: readonly ProgressLevel[], furthest: number): { stage: Stage; state: RoadState }[] {
  const current = stageOfIndex(furthest);
  let nextShown = false;
  return STAGES.map((def) => {
    const stage = def.stage;
    if (stageCleared(save, levels, stage)) return { stage, state: 'done' };
    if (stage === current) return { stage, state: 'current' };
    if (!nextShown && ticketState(save, levels, stage) === 'buy') {
      nextShown = true;
      return { stage, state: 'next' };
    }
    return { stage, state: 'locked' };
  });
}

/** The player's title: the stage they are playing, and the champion once the World Final is won. */
export function playerTitle(save: ProgressSave, levels: readonly ProgressLevel[], furthest: number): string {
  if (stageCleared(save, levels, 5)) return CHAMPION_TITLE;
  return stageDef(stageOfIndex(furthest)).title;
}

/** Coins a stage pays a player who scores each chance once and wins its boss: 25 a chance, plus its reward. */
export const leastStageCoins = (stage: Stage): number => 25 * stageDef(stage).chances + stageDef(stage).reward;

/** The story card of a stage shows once, on its first chance, and never on stage 1. */
export const storyDue = (save: { story: readonly number[] }, stage: Stage, firstChance: boolean): boolean => stage > 1 && firstChance && !save.story.includes(stage);

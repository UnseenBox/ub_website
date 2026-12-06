import type { LevelDefinition } from '../levels/LevelDefinition';

/** Where SNEAKY FLICK keeps how far the player has got. Only SNEAKY FLICK has jobs, so the key is its own. */
export const JOBS_KEY = 'sneaky-flick-jobs';

/** The part of localStorage the run needs, so tests can hand it a map. */
export type JobStore = Pick<Storage, 'getItem' | 'setItem'>;

interface Progress {
  /** The furthest job opened, by its place in the list. Equals the list's length once every job is won. */
  reached: number;
  /** The best stars won on each job, by its id. */
  stars: Record<string, number>;
}

/**
 * SNEAKY FLICK's jobs, one after the other: the player starts on the furthest job reached, a first win opens the next
 * one, and the best stars of each are kept. A broken save or a storage that refuses to write never stops play.
 */
export class HeistRun {
  private index = 0;
  private progress: Progress;

  constructor(
    readonly jobs: readonly LevelDefinition[],
    readonly store: JobStore | null,
  ) {
    this.progress = load(store, jobs.length);
  }

  /** The job to open the game on: the furthest reached, or the last one once all are won. */
  start(): LevelDefinition {
    this.index = Math.min(this.progress.reached, this.jobs.length - 1);
    return this.current();
  }

  current(): LevelDefinition {
    return this.jobs[this.index];
  }

  /** Records a win of the current job with `stars`. True when it is the first win, which opens the next job. */
  clear(stars: number): boolean {
    const id = this.current().id;
    this.progress.stars[id] = Math.max(this.progress.stars[id] ?? 0, stars);
    const first = this.progress.reached <= this.index;
    if (first) this.progress.reached = this.index + 1;
    this.save();
    return first;
  }

  /** True when there is a job after this one and it is open. */
  hasNext(): boolean {
    return this.index + 1 < this.jobs.length && this.progress.reached > this.index;
  }

  /** Moves on to the next job, or stays put and gives null when there is none open. */
  next(): LevelDefinition | null {
    if (!this.hasNext()) return null;
    this.index++;
    return this.current();
  }

  /** True for a job the player may play: every job up to and including the furthest reached. */
  isOpen(index: number): boolean {
    return Number.isInteger(index) && index >= 0 && index < this.jobs.length && index <= this.progress.reached;
  }

  /** Makes job `index` the current one, as the menu does. Null, and nothing changes, if it is not open. */
  pick(index: number): LevelDefinition | null {
    if (!this.isOpen(index)) return null;
    this.index = index;
    return this.current();
  }

  stars(id: string): number {
    return this.progress.stars[id] ?? 0;
  }

  /** Where the player is in the run: job `n` of `of`. */
  place(): { n: number; of: number } {
    return { n: this.index + 1, of: this.jobs.length };
  }

  /** `JOB 2/8`. */
  label(): string {
    const { n, of } = this.place();
    return `JOB ${n}/${of}`;
  }

  private save(): void {
    try {
      this.store?.setItem(JOBS_KEY, JSON.stringify(this.progress));
    } catch {
      // A full or locked storage only costs the player their place next time.
    }
  }
}

function load(store: JobStore | null, count: number): Progress {
  let raw: unknown = null;
  try {
    raw = JSON.parse(store?.getItem(JOBS_KEY) ?? 'null');
  } catch {
    raw = null;
  }
  const o = typeof raw === 'object' && raw !== null ? (raw as Partial<Progress>) : {};
  const reached = typeof o.reached === 'number' && Number.isFinite(o.reached) ? Math.max(0, Math.min(count, Math.floor(o.reached))) : 0;
  const stars: Record<string, number> = {};
  if (typeof o.stars === 'object' && o.stars !== null) for (const [id, n] of Object.entries(o.stars)) if (typeof n === 'number') stars[id] = n;
  return { reached, stars };
}

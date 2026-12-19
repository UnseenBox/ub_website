import type { UiIconKey } from '../art/UiIcons';

/**
 * Daily weather (December 2026 update). Every in-game day has one weather; tomorrow's is known a day ahead (the
 * forecast). The first days are always sunny so a new player learns the basics first. Seasons of 7 days change the odds.
 *
 * Each weather has a downside and an upside, and a piece of Gear that softens the downside:
 * - heat: swings cost more stamina (Water Bottle halves it), but the ground is softer (deeper swings);
 * - rain: mud makes swings shallower (Rain Boots), but more finds wash loose (water in holes is switched off for now);
 * - snow: snow fills holes (Snow Scoop clears it faster), but rocks found today are worth more.
 * Pure logic: no Phaser.
 */
export type WeatherKind = 'sunny' | 'heat' | 'rain' | 'snow';

export interface WeatherDef {
  label: string;
  /** One short line for the day-start message. */
  line: string;
  icon: UiIconKey;
  /** Water / snow falling into dug columns, field units per second. */
  rain: number;
  snow: number;
  /** Water evaporating and snow melting, units per second. */
  evaporate: number;
  melt: number;
}

export const WEATHER: Record<WeatherKind, WeatherDef> = {
  sunny: { label: 'Sunny', line: 'A fine day for digging', icon: 'sun', rain: 0, snow: 0, evaporate: 0.25, melt: 0.6 },
  heat: { label: 'Heat wave', line: 'Tiring, but the ground is soft', icon: 'heat', rain: 0, snow: 0, evaporate: 0.8, melt: 2 },
  // No water in the holes for now (it needs its own rework): rain is mud and more finds.
  rain: { label: 'Rain', line: 'Sticky mud, but more finds', icon: 'rain', rain: 0, snow: 0, evaporate: 2, melt: 1 },
  snow: { label: 'Snow', line: 'Snow fills holes, rocks pay more', icon: 'snow', rain: 0, snow: 0.45, evaporate: 0, melt: 0 },
};

export const WEATHER_CONFIG = {
  /** Days 1..3 are always sunny. */
  firstWeatherDay: 4,
  seasonDays: 7,
  /** Weights per season (spring, summer, autumn, winter): sunny, heat, rain, snow. */
  seasons: [
    [52, 10, 33, 5],
    [50, 35, 15, 0],
    [50, 5, 35, 10],
    [45, 0, 15, 40],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  heatStamina: 0.3,
  heatDepth: 0.15,
  mudDepth: 0.15,
  rainFinds: 0.2,
  snowValue: 0.2,
  /** Share of yesterday's water / snow that is still there the next morning (more on its own kind of day). */
  overnightKeep: 0.35,
};

const KINDS: readonly WeatherKind[] = ['sunny', 'heat', 'rain', 'snow'];

/** Gear levels that soften the weather (store upgrades). */
export interface WeatherGear {
  cooler: number;
  boots: number;
}

export interface WeatherSave {
  day: number;
  today: WeatherKind;
  tomorrow: WeatherKind;
}

export class WeatherSystem {
  day = 1;
  today: WeatherKind = 'sunny';
  tomorrow: WeatherKind = 'sunny';
  /** Off in the dream: always sunny. */
  enabled = true;

  /** The weather the game plays with right now. */
  get current(): WeatherKind {
    return this.enabled ? this.today : 'sunny';
  }

  get def(): WeatherDef {
    return WEATHER[this.current];
  }

  /** The weather of a day (the forecast is rolled once, a day ahead). */
  roll(day: number, rng: () => number): WeatherKind {
    const C = WEATHER_CONFIG;
    if (day < C.firstWeatherDay) return 'sunny';
    const w = C.seasons[Math.floor((day - 1) / C.seasonDays) % C.seasons.length];
    let r = rng() * (w[0] + w[1] + w[2] + w[3]);
    for (let i = 0; i < 4; i++) {
      r -= w[i];
      if (r <= 0) return KINDS[i];
    }
    return 'sunny';
  }

  /** A new day begins: the forecast comes true and tomorrow's is rolled. */
  startDay(day: number, rng: () => number): void {
    if (day === this.day) return;
    this.today = day === this.day + 1 ? this.tomorrow : this.roll(day, rng);
    this.day = day;
    this.tomorrow = this.roll(day + 1, rng);
  }

  /** Back to day one of a new run. */
  reset(rng: () => number): void {
    this.day = 1;
    this.today = 'sunny';
    this.tomorrow = this.roll(2, rng);
  }

  /** Multiplier on the stamina a swing costs. */
  staminaMult(gear: WeatherGear): number {
    if (this.current !== 'heat') return 1;
    return 1 + WEATHER_CONFIG.heatStamina * (1 - 0.5 * Math.min(2, gear.cooler));
  }

  /** Multiplier on how deep a swing goes (soft ground in the heat, mud in the rain). */
  depthMult(gear: WeatherGear): number {
    if (this.current === 'heat') return 1 + WEATHER_CONFIG.heatDepth;
    if (this.current === 'rain') return 1 - WEATHER_CONFIG.mudDepth * (1 - 0.5 * Math.min(2, gear.boots));
    return 1;
  }

  /** Multiplier on the chance that a swing turns up a rock. */
  get findMult(): number {
    return this.current === 'rain' ? 1 + WEATHER_CONFIG.rainFinds : 1;
  }

  /** Multiplier on the value of rocks found today. */
  get valueMult(): number {
    return this.current === 'snow' ? 1 + WEATHER_CONFIG.snowValue : 1;
  }

  toSave(): WeatherSave {
    return { day: this.day, today: this.today, tomorrow: this.tomorrow };
  }

  /** Restores a save; anything broken leaves the defaults (sunny today, a fresh forecast). */
  restore(data: unknown, day: number, rng: () => number): void {
    const d = data as Partial<WeatherSave> | null;
    if (d && typeof d === 'object' && KINDS.includes(d.today as WeatherKind) && KINDS.includes(d.tomorrow as WeatherKind) && d.day === day) {
      this.day = day;
      this.today = d.today as WeatherKind;
      this.tomorrow = d.tomorrow as WeatherKind;
      return;
    }
    this.day = day;
    this.today = day < WEATHER_CONFIG.firstWeatherDay ? 'sunny' : this.roll(day, rng);
    this.tomorrow = this.roll(day + 1, rng);
  }
}

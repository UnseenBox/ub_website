// Our own count of where players get to and where they stop (see docs/ANALYTICS.md). No
// names, and no id that outlives the visit: a random label made as the page opens ties one
// visit's events together. Without somewhere to send them (VITE_TELEMETRY_URL) it does nothing.

import { isTestMode } from '../game/testMode';
import { targetFor } from './earlyBoot';
import { deviceKind } from './flags';

export { pageBeacon, targetFor } from './earlyBoot';

declare const __FOG_BUILD__: string;

export type Props = Record<string, string | number | boolean | null>;

export interface Outgoing {
  session: string;
  build: string;
  device: string;
  lang: string;
  events: { name: string; t: number; props: Props }[];
}

/** Events in one request, and in one whole visit. */
export const MAX_BATCH = 40;
const MAX_VISIT = 600;
const MAX_WORD = 200;

export interface TelemetryConfig {
  url: string;
  build: string;
  session: string;
  lang: string;
  device: () => string;
  /** Seconds since the page opened. */
  now: () => number;
  send: (url: string, body: string) => void;
}

export class Telemetry {
  private queue: Outgoing['events'] = [];
  private readonly firsts = new Set<string>();
  private total = 0;

  constructor(private readonly cfg: TelemetryConfig) {}

  /** Something happened. Never throws, and never holds the game up. */
  track(name: string, props: Props = {}): void {
    if (!this.cfg.url || this.total >= MAX_VISIT) return;
    this.total++;
    const short: Props = {};
    for (const [k, v] of Object.entries(props)) short[k] = typeof v === 'string' ? v.slice(0, MAX_WORD) : v;
    this.queue.push({ name, t: Math.round(this.cfg.now() * 100) / 100, props: short });
    if (this.queue.length >= MAX_BATCH) this.flush();
  }

  /** Something that counts only the first time in a visit. */
  once(name: string, props?: Props): void {
    if (this.firsts.has(name)) return;
    this.firsts.add(name);
    this.track(name, props);
  }

  /** Sends what has gathered. */
  flush(): void {
    while (this.queue.length) {
      const events = this.queue.splice(0, MAX_BATCH);
      const { session, build, lang } = this.cfg;
      try {
        this.cfg.send(this.cfg.url, JSON.stringify({ session, build, device: this.cfg.device(), lang, events } satisfies Outgoing));
      } catch {
        /* counting must never break the game */
      }
    }
  }
}

/** A plain-text POST with no cookies: it needs no permission request first, and outlives the page. */
function post(url: string, body: string): void {
  void fetch(url, { method: 'POST', body, keepalive: true, credentials: 'omit', mode: 'cors', headers: { 'Content-Type': 'text/plain' } })
    .catch(() => undefined);
}

const inPage = typeof window !== 'undefined' && typeof location !== 'undefined';
const visit = inPage ? (window as unknown as { __fogVisit?: { session: string } }).__fogVisit : undefined;

/** The one for the page. Test mode and a developer's own machine stay out of the numbers. */
export const telemetry = new Telemetry({
  url: inPage && !isTestMode() ? targetFor(String(import.meta.env.VITE_TELEMETRY_URL ?? ''), location.hostname) : '',
  build: typeof __FOG_BUILD__ === 'string' ? __FOG_BUILD__ : 'dev',
  session: visit?.session ?? (Math.random().toString(36).slice(2, 8) + Date.now().toString(36)).slice(0, 16),
  lang: typeof navigator === 'undefined' ? '' : navigator.language ?? '',
  device: () => deviceKind() ?? (inPage && window.matchMedia?.('(pointer: coarse)').matches ? 'mobile' : 'desktop'),
  now: () => performance.now() / 1000,
  send: post,
});

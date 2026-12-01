import { describe, expect, it } from 'vitest';
// The website's own check of what arrives: what the game sends must pass it.
import { parseBatch } from '../../../lib/telemetry/events';
import { MAX_BATCH, Telemetry, pageBeacon, targetFor, type Outgoing } from './telemetry';

function bench(url = 'https://example.test/api/telemetry') {
  const sent: Outgoing[] = [];
  let seconds = 0;
  const t = new Telemetry({
    url, build: 'b1', session: 'abc123def4', lang: 'ar-SA', device: () => 'mobile', now: () => seconds,
    send: (_url, body) => { sent.push(JSON.parse(body) as Outgoing); },
  });
  return { t, sent, at: (s: number) => { seconds = s; } };
}

describe('our own event tracking', () => {
  it('sends what happened, with when, in one batch', () => {
    const { t, sent, at } = bench();
    at(2.5);
    t.track('loading_stop', { ms: 2500 });
    at(9);
    t.track('wave_start', { mission: 'a1m1', wave: 1 });
    expect(sent).toEqual([]);
    t.flush();
    expect(sent).toEqual([{
      session: 'abc123def4', build: 'b1', device: 'mobile', lang: 'ar-SA',
      events: [
        { name: 'loading_stop', t: 2.5, props: { ms: 2500 } },
        { name: 'wave_start', t: 9, props: { mission: 'a1m1', wave: 1 } },
      ],
    }]);
    t.flush();
    expect(sent).toHaveLength(1); // nothing left
  });

  it('sends by itself once enough has gathered, in batches the website takes', () => {
    const { t, sent } = bench();
    for (let i = 0; i < MAX_BATCH + 3; i++) t.track('button', { id: 'next' });
    expect(sent).toHaveLength(1);
    expect(sent[0].events).toHaveLength(MAX_BATCH);
    t.flush();
    expect(parseBatch(JSON.stringify(sent[0]))!.events).toHaveLength(MAX_BATCH);
  });

  it('counts a first only once, and stops a runaway visit', () => {
    const { t, sent } = bench();
    t.once('first_kill');
    t.once('first_kill');
    t.flush();
    expect(sent[0].events).toHaveLength(1);
    for (let i = 0; i < 2000; i++) t.track('error', { message: 'boom' });
    t.flush();
    expect(sent.flatMap((b) => b.events).length).toBeLessThanOrEqual(600);
  });

  it('says nothing at all with nowhere to send it, and never throws', () => {
    const quiet = bench('');
    quiet.t.track('wave_start');
    quiet.t.flush();
    expect(quiet.sent).toEqual([]);
    const broken = new Telemetry({
      url: 'https://example.test/x', build: 'b', session: 'abc123def4', lang: 'en', device: () => 'desktop', now: () => 0,
      send: () => { throw new Error('blocked'); },
    });
    broken.track('wave_start');
    expect(() => broken.flush()).not.toThrow();
  });

  it('keeps long words short, so the website accepts them', () => {
    const { t, sent } = bench();
    t.track('error', { message: 'x'.repeat(900) });
    t.flush();
    expect(parseBatch(JSON.stringify(sent[0]))!.events[0].props.message).toHaveLength(200);
  });

  it('stays away from the real address on a machine of its own', () => {
    const real = 'https://example.test/api/telemetry';
    expect(targetFor(real, 'localhost')).toBe('');
    expect(targetFor(real, '127.0.0.1')).toBe('');
    expect(targetFor(real, 'games.crazygames.com')).toBe(real);
    expect(targetFor('http://localhost:5204/t', 'localhost')).toBe('http://localhost:5204/t');
    expect(targetFor('', 'games.crazygames.com')).toBe('');
  });

  it('announces the page itself before any of the game has loaded', () => {
    const posted: { url: string; body: string }[] = [];
    const win: Record<string, unknown> = { location: { hostname: 'games.crazygames.com' } };
    new Function('window', 'fetch', 'performance', 'navigator', pageBeacon('https://example.test/t', 'b7'))(
      win,
      (url: string, init: { body: string }) => { posted.push({ url, body: init.body }); return Promise.resolve(); },
      { now: () => 420 },
      { language: 'ar' },
    );
    expect(posted).toHaveLength(1);
    const batch = parseBatch(posted[0].body)!;
    expect(batch.events).toEqual([{ name: 'html_ready', t: 0.42, props: {} }]);
    expect((win.__fogVisit as { session: string }).session).toBe(batch.session);
    // …says nothing from a developer's own machine, except to that machine.
    const hosts: string[] = [];
    for (const url of ['https://example.test/t', 'http://localhost:5204/t']) {
      new Function('window', 'fetch', 'performance', 'navigator', pageBeacon(url, 'b7'))(
        { location: { hostname: 'localhost' } }, (to: string) => { hosts.push(to); return Promise.resolve(); }, { now: () => 1 }, { language: 'en' },
      );
    }
    expect(hosts).toEqual(['http://localhost:5204/t']);
  });
});

describe('the website’s check of a batch', () => {
  const good = { session: 'abc123def4', build: 'b', device: 'mobile', lang: 'ar', events: [{ name: 'wave_start', t: 1, props: { wave: 1 } }] };

  it('takes a good batch and refuses anything else', () => {
    expect(parseBatch(JSON.stringify(good))).toEqual(good);
    expect(parseBatch('not json')).toBeNull();
    expect(parseBatch('[]')).toBeNull();
    expect(parseBatch(JSON.stringify({ ...good, session: 'a b' }))).toBeNull();
    expect(parseBatch(JSON.stringify({ ...good, events: [] }))).toBeNull();
    expect(parseBatch(JSON.stringify({ ...good, events: Array(51).fill(good.events[0]) }))).toBeNull();
    expect(parseBatch('x'.repeat(40_000))).toBeNull();
  });

  it('drops events and values that are not plain', () => {
    const odd = { ...good, events: [{ name: 'Bad Name', t: 1 }, { name: 'ok', t: -1 }, { name: 'ok', t: 2, props: { a: { deep: 1 }, b: 'yes', c: true, d: null } }] };
    expect(parseBatch(JSON.stringify(odd))!.events).toEqual([{ name: 'ok', t: 2, props: { b: 'yes', c: true, d: null } }]);
  });
});

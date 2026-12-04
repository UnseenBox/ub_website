import { describe, expect, it } from 'vitest';
import { ACT_MAPS } from './actCards';
import { ENDINGS } from './endings';
import { ENEMIES } from './enemies';
import { LOCATIONS } from './locations';
import { MISSIONS } from './missions';
import { SIDE_QUESTS } from './quests';
import { FIELD_NOTES } from './retention';
import { RECRUITS } from './squad';
import { GOLD_CAGES } from './cages';

const campaign = MISSIONS.filter((m) => !m.mode);

/** Every piece of text in a value a player could read (ids and keys, all lower-case words, are skipped). */
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') {
    if (!/^[a-z0-9_]+$/.test(v)) out.push(v);
  } else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out));
  return out;
}

const radio = [...campaign.flatMap((m) => [...m.brief, ...m.debrief]), ...SIDE_QUESTS.flatMap((q) => q.mission.brief)];

describe('the story', () => {
  it('no player text says lab or laboratory', () => {
    const all = strings([MISSIONS, SIDE_QUESTS, LOCATIONS, ENEMIES, ENDINGS, FIELD_NOTES, RECRUITS, ACT_MAPS]);
    const bad = all.filter((s) => /\blab(s|oratory|oratories)?\b/i.test(s));
    expect(bad).toEqual([]);
  });

  it('every act mentions Juniper', () => {
    for (let act = 1; act <= 5; act++) {
      expect(ACT_MAPS[act].card.some((t) => /Juniper|her bell/.test(t)) || act === 5, `act ${act} card`).toBe(true);
      const lines = campaign.filter((m) => m.act === act).flatMap((m) => [...m.brief, ...m.debrief]);
      expect(lines.some((l) => /Juniper/.test(l.text)), `act ${act}`).toBe(true);
    }
  });

  it('every mission has a brief and a debrief', () => {
    for (const m of campaign) {
      expect(m.brief.length, m.id).toBeGreaterThan(0);
      expect(m.debrief.length, m.id).toBeGreaterThan(0);
    }
  });

  it('radio lines fit 70 characters', () => {
    const long = radio.filter((l) => l.text.length > 70).map((l) => `${l.who}: ${l.text}`);
    expect(long).toEqual([]);
  });

  it('Varga is the vet, not a scientist', () => {
    const vet = strings([MISSIONS, SIDE_QUESTS, ENDINGS, ENEMIES, FIELD_NOTES, ACT_MAPS]).filter((s) => /\b(culture|specimen|sample|samples|spores?|experiment)\b/i.test(s));
    expect(vet).toEqual([]);
  });

  it('the endings are about the cats', () => {
    for (const act of [3, 4, 5] as const) expect(ENDINGS[act].lines.some((l) => /\bcats?\b/i.test(l.text)), `act ${act}`).toBe(true);
    expect(ENDINGS[5].lines.some((l) => /Juniper/.test(l.text))).toBe(true);
  });

  it('a cat soldier only speaks once freed from its gold cage', () => {
    const order = campaign.map((m) => m.id);
    const joins: Record<string, number> = {};
    for (const [mission, id] of Object.entries(GOLD_CAGES)) joins[RECRUITS.find((r) => r.id === id)!.name.toUpperCase()] = order.indexOf(mission);
    for (const [i, m] of campaign.entries()) {
      for (const l of m.brief) if (l.who in joins) expect(joins[l.who], `${m.id} brief ${l.who}`).toBeLessThan(i);
      for (const l of m.debrief) if (l.who in joins) expect(joins[l.who], `${m.id} debrief ${l.who}`).toBeLessThanOrEqual(i);
    }
    for (const q of SIDE_QUESTS) for (const l of q.mission.brief) {
      if (l.who in joins) expect(joins[l.who], `${q.id} ${l.who}`).toBeLessThanOrEqual(order.indexOf(q.after));
    }
  });
});

describe('the slice speaks in one voice', () => {
  it('missions 1 to 3: no supplies, no grim "Warden, they", every line short', () => {
    for (const id of ['a1m1', 'a1m2', 'a1m3']) {
      const m = MISSIONS.find((x) => x.id === id)!;
      for (const l of [...m.brief, ...m.debrief]) {
        expect(/suppl/i.test(l.text), `${id}: ${l.text}`).toBe(false);
        expect(l.text.includes('Warden, they'), `${id}: ${l.text}`).toBe(false);
        expect(l.text.length, `${id}: ${l.text}`).toBeLessThanOrEqual(70);
      }
    }
  });
});

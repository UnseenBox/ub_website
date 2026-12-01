// Where the player holds the line from. The field and the fight work the same from every
// place; what frames it changes: the cover in front, what stands at either side, and what
// is overhead. Neighbouring missions use different places. (The door-gunner mission keeps the
// bunker underneath its helicopter door.)

import type { LocationId } from './locations';

export type ViewId = 'bunker' | 'roof' | 'ledge' | 'tower' | 'window' | 'barricade';

export const VIEWS: Record<ViewId, { name: string }> = {
  bunker: { name: 'BUNKER' },
  roof: { name: 'ROOFTOP' },
  ledge: { name: 'BROKEN EDGE' },
  tower: { name: 'WATCHTOWER' },
  window: { name: 'HOUSE WINDOW' },
  barricade: { name: 'BARRICADE' },
};

export const MISSION_VIEWS: Record<string, ViewId> = {
  a1m1: 'bunker', a1m2: 'barricade', a1m3: 'tower', a1m4: 'roof', a1m5: 'window', a1m6: 'ledge', a1m7: 'roof', a1m8: 'tower', a1m9: 'bunker',
  a2m1: 'window', a2m2: 'tower', a2m3: 'ledge', a2m4: 'roof', a2m5: 'barricade', a2m6: 'ledge', a2m7: 'tower', a2m8: 'window', a2m9: 'bunker',
  a3m1: 'ledge', a3m2: 'barricade', a3m3: 'bunker', a3m4: 'roof', a3m5: 'ledge', a3m6: 'window', a3m7: 'barricade', a3m8: 'roof', a3m9: 'bunker',
  a4m1: 'barricade', a4m2: 'roof', a4m3: 'window', a4m4: 'tower', a4m5: 'ledge', a4m6: 'barricade', a4m7: 'ledge', a4m8: 'tower', a4m9: 'roof', a4m10: 'bunker',
  a5m1: 'ledge', a5m2: 'bunker', a5m3: 'barricade', a5m4: 'window', a5m5: 'roof', a5m6: 'tower', a5m7: 'ledge', a5m8: 'bunker',
  s1: 'window', s2: 'barricade', s3: 'roof', s4: 'tower', s5: 'ledge', s6: 'bunker', s7: 'window', s8: 'roof',
  endless: 'bunker',
};

const BY_LOCATION: Partial<Record<LocationId, ViewId>> = {
  orchard: 'barricade', station: 'roof', town: 'window', highway: 'ledge', bridge: 'barricade', quarry: 'ledge',
  railyard: 'roof', gate: 'barricade', harbour: 'barricade', lighthouse: 'tower', fort: 'ledge',
};

/** The place a battle is fought from. */
export function viewFor(m: { id: string; location: LocationId; view?: ViewId }): ViewId {
  return m.view ?? MISSION_VIEWS[m.id] ?? BY_LOCATION[m.location] ?? 'bunker';
}

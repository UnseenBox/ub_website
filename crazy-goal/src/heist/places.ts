/**
 * Where SNEAKY FLICK's jobs happen and what is stolen. Each place is one building with its own floor, walls, the rooms
 * round the one you play in, and the getaway car waiting in the street outside its exit door. Drawing data only:
 * nothing here changes how a job plays.
 */

export type PlaceId = 'city-museum' | 'royal-bank' | 'history-museum' | 'gold-reserve';
export type LootId = 'diamond' | 'ruby' | 'crown' | 'idol' | 'gold' | 'cash';

/** How a job looks: the building and the thing being stolen. */
export interface HeistLook {
  place: PlaceId;
  loot: LootId;
}

export interface WallLook {
  /** The top of the wall, seen from above. */
  top: string;
  /** Its face, toward the viewer. */
  side: string;
  /** The trim along its top. */
  rail: string;
}

export interface Place {
  id: PlaceId;
  /** Shown on the menu and the job card. */
  name: string;
  kind: 'museum' | 'bank';
  wall: WallLook;
  /** The getaway car's paint. */
  car: string;
  /** The exit sign over the door, and the light it throws. */
  sign: string;
}

export const PLACES: Readonly<Record<PlaceId, Place>> = {
  'city-museum': {
    id: 'city-museum',
    name: 'CITY MUSEUM',
    kind: 'museum',
    wall: { top: '#efe9dd', side: '#b9ad97', rail: '#d4a52a' },
    car: '#d6332e',
    sign: '#3ddc84',
  },
  'royal-bank': {
    id: 'royal-bank',
    name: 'ROYAL BANK',
    kind: 'bank',
    wall: { top: '#e6dcc4', side: '#8a7a5c', rail: '#c9962b' },
    car: '#1d2230',
    sign: '#3ddc84',
  },
  'history-museum': {
    id: 'history-museum',
    name: 'HISTORY MUSEUM',
    kind: 'museum',
    wall: { top: '#dcc69c', side: '#a08659', rail: '#7a5a2e' },
    car: '#f2b81f',
    sign: '#3ddc84',
  },
  'gold-reserve': {
    id: 'gold-reserve',
    name: 'GOLD RESERVE',
    kind: 'bank',
    wall: { top: '#a7b0ba', side: '#59626d', rail: '#f2c14a' },
    car: '#2f7d4f',
    sign: '#3ddc84',
  },
};

/** What each piece of loot is called on the job card. */
export const LOOT_NAMES: Readonly<Record<LootId, string>> = {
  diamond: 'THE DIAMOND',
  ruby: 'THE RUBY',
  crown: 'THE CROWN',
  idol: 'THE GOLDEN IDOL',
  gold: 'GOLD BARS',
  cash: 'BAG OF CASH',
};

/** A level drawn as a heist that says nothing of its own is the City Museum's diamond job. */
export const DEFAULT_LOOK: HeistLook = { place: 'city-museum', loot: 'diamond' };

/** How a level is drawn as a heist: its own look, or the City Museum's diamond job. */
export const heistLookOf = (def: { heist?: HeistLook }): HeistLook => def.heist ?? DEFAULT_LOOK;

/** The building a level is drawn in. */
export const placeOf = (def: { heist?: HeistLook }): Place => PLACES[heistLookOf(def).place];

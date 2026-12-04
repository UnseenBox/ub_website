// Every picture the cat story needs: the opening cutscene, the story beats, cages and cats in
// the field, the cat soldiers, their portraits, the Snatcher, the gun truck and the menu.
// A picture saved as src/assets/cats/<key>.webp replaces its placeholder with no code change;
// until then rendering/CatPlaceholders.ts paints a plain stand-in under the same key.
// docs/CAT_ART_LIST.md is the list for the artist; a test keeps the two in step.

export type CatArtGroup = 'intro' | 'beat' | 'field' | 'soldier' | 'portrait' | 'monster' | 'vehicle' | 'menu';

export interface CatArt {
  key: string;
  w: number;
  h: number;
  /** Origin used when the picture is placed (0..1 of width, height). */
  pivot: [number, number];
  /** Loaded before the first battle (the cutscene and the first fight); the rest come later. */
  eager: boolean;
  group: CatArtGroup;
  /** What the picture shows, for the artist. */
  look: string;
}

const FRAME = (key: string, group: CatArtGroup, eager: boolean, look: string): CatArt =>
  ({ key, w: 1280, h: 720, pivot: [0.5, 0.5], eager, group, look });

const SOLDIERS: [string, string][] = [
  ['dot', 'Patches: calico cat, welding goggles pushed up on her head, tool belt, a spanner in one paw'],
  ['mara', 'Ghost: lean white cat, one blue eye and one green, long rifle with a scope, hood of grey cloth'],
  ['brick', 'Meatball: huge orange tom, round as a barrel, belt-fed machine gun, ammo belts across his chest'],
  ['kestrel', 'Kestrel: sleek grey cat, flight helmet and goggles, red flight scarf, headset'],
  ['rook', 'Rook: black cat with an eyepatch, grenade bandolier, cool and calm'],
  ['vesna', 'Duchess: fluffy grey Persian with a pearl collar, mortar tube beside her, unimpressed look'],
  ['diesel', 'Diesel: scarred brown tabby tom, trucker cap, fingerless gloves, chewing a toothpick'],
];

export const CAT_ART: CatArt[] = [
  FRAME('intro_1', 'intro', true, 'Night at the sandbag bunker in the rain; Juniper (small black-and-white tuxedo cat, red collar, brass bell) sits on the sandbags purring, a radio glowing beside her'),
  FRAME('intro_2', 'intro', true, 'Close on Juniper: ears flat, fur up, staring into the dark field and hissing; the bell is still'),
  FRAME('intro_3', 'intro', true, 'Wide valley at night: grey-green fog pouring over the hills, hundreds of glowing cat eyes in farm windows going out one by one'),
  FRAME('intro_4', 'intro', true, 'A long clawed hand reaching out of the fog; Juniper being dragged away in a rusted cage, yowling, bell swinging'),
  FRAME('intro_5', 'intro', true, 'Close-up of a gunner\'s gloved hands grabbing a rifle off the sandbags, rain on the barrel'),
  FRAME('intro_6', 'intro', true, 'The bunker seen from the field, fog at its feet, one lamp burning: empty space at the top for the FOGLINE title'),
  FRAME('beat_bell', 'beat', false, 'End of Act 1: the fog line at dawn, a tiny brass bell glinting far off on the north road'),
  FRAME('beat_collar', 'beat', false, 'Act 2: on a wet bridge, an open cage with Juniper\'s red collar and bell hooked on the bars'),
  FRAME('beat_empty_cage', 'beat', false, 'Act 3: inside Meridian Station\'s cage hall, rows of opened cages and freed cats; one cage marked with a red tag stands empty'),
  FRAME('beat_meow', 'beat', false, 'Act 4: the lighthouse radio room in a storm, the radio speaker lit, a ghost ship\'s lights out at sea'),
  FRAME('beat_reunion_1', 'beat', false, 'Finale: the last cage on the mountain pass, Juniper inside, looking up'),
  FRAME('beat_reunion_2', 'beat', false, 'Finale: the gunner kneeling, the cage door open, Juniper leaping into their arms'),
  FRAME('beat_reunion_3', 'beat', false, 'Finale: sunrise over the cleared valley, the gunner and Juniper on the bunker, the cat soldiers around them'),
  { key: 'cage_closed', w: 256, h: 256, pivot: [0.5, 1], eager: true, group: 'field', look: 'Rusted iron cage seen from the front, padlock glowing faintly, two or three frightened cats inside' },
  { key: 'cage_open', w: 256, h: 256, pivot: [0.5, 1], eager: true, group: 'field', look: 'The same cage with its door hanging open and the broken padlock on the ground, empty' },
  { key: 'cage_gold', w: 256, h: 256, pivot: [0.5, 1], eager: false, group: 'field', look: 'A heavier cage with brass bars and a gold padlock, one soldier cat inside gripping the bars' },
  { key: 'cage_carried', w: 256, h: 256, pivot: [0.5, 1], eager: false, group: 'field', look: 'The rusted cage strapped with chains for carrying on a monster\'s back, cats inside, seen from behind' },
  { key: 'cat_run_a', w: 128, h: 96, pivot: [0.5, 1], eager: true, group: 'field', look: 'Ginger cat running full tilt toward the viewer, ears back, side view three quarters' },
  { key: 'cat_run_b', w: 128, h: 96, pivot: [0.5, 1], eager: true, group: 'field', look: 'Grey tabby cat running full tilt toward the viewer, ears back' },
  { key: 'cat_run_c', w: 128, h: 96, pivot: [0.5, 1], eager: true, group: 'field', look: 'Black cat running full tilt toward the viewer, ears back' },
  { key: 'cat_run_d', w: 128, h: 96, pivot: [0.5, 1], eager: true, group: 'field', look: 'White cat with brown patches running full tilt toward the viewer' },
  { key: 'cat_hide', w: 128, h: 96, pivot: [0.5, 1], eager: true, group: 'field', look: 'A cat crouched flat behind a rock, ears flat, eyes wide, hiding' },
  { key: 'icon_cat', w: 64, h: 64, pivot: [0.5, 0.5], eager: true, group: 'field', look: 'Small HUD icon: a cat head silhouette in warm off-white, bold and readable at 24 px' },
  ...SOLDIERS.map(([id, look]): CatArt => ({ key: `soldier_${id}`, w: 256, h: 320, pivot: [0.5, 1], eager: false, group: 'soldier', look: `${look}; full figure, standing at a bunker window, seen from inside` })),
  ...SOLDIERS.map(([id, look]): CatArt => ({ key: `portrait_${id}`, w: 256, h: 256, pivot: [0.5, 0.5], eager: false, group: 'portrait', look: `${look}; head and shoulders portrait, dark background` })),
  { key: 'portrait_hale', w: 256, h: 256, pivot: [0.5, 0.5], eager: false, group: 'portrait', look: 'Major Hale: old ginger tom, one torn ear, grey muzzle, green beret, head and shoulders, dark background' },
  { key: 'portrait_varga', w: 256, h: 256, pivot: [0.5, 0.5], eager: false, group: 'portrait', look: 'Varga the vet: Siamese cat, cream fur with dark points, blue eyes, round spectacles, head and shoulders, dark background' },
  { key: 'portrait_juniper', w: 256, h: 256, pivot: [0.5, 0.5], eager: false, group: 'portrait', look: 'Juniper: small black-and-white tuxedo cat, red collar with a brass bell, head and shoulders, dark background' },
  { key: 'snatcher', w: 1024, h: 1024, pivot: [0.5, 1], eager: false, group: 'monster', look: 'The Snatcher: tall, thin fog creature with long arms and a hunched back carrying a chained cage; separate body parts on one sheet like the other monsters (head, torso, upper arm, forearm, hand, thigh, shin)' },
  { key: 'gun_truck', w: 640, h: 320, pivot: [0.5, 1], eager: false, group: 'vehicle', look: 'Battered pickup truck seen from the side, a mounted machine gun in the bed, Diesel at the wheel, mud and dents' },
  { key: 'view_truck_turret', w: 1280, h: 720, pivot: [0.5, 0.5], eager: false, group: 'vehicle', look: 'First-person view from the truck bed: the turret ring and gun shield around the edges, the road and fog ahead in the middle (middle transparent)' },
  FRAME('menu_bg_cats', 'menu', false, 'Title screen: the bunker at dusk, the cat soldiers on the sandbags, Meridian Station glowing in the fog on the hill behind'),
];

const BY_KEY = new Map(CAT_ART.map((a) => [a.key, a]));

export function catArt(key: string): CatArt {
  const a = BY_KEY.get(key);
  if (!a) throw new Error(`[fogline] no cat art ${key}`);
  return a;
}

/** Supplied pictures, by key (files in src/assets/cats/<key>.webp). */
const files = import.meta.glob('../assets/cats/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const CAT_PICTURES: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]),
);

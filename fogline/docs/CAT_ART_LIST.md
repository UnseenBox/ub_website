# Cat art list

Every picture the cat story needs. Save each one as `fogline/src/assets/cats/<key>.webp`
(the key is the file name) and it replaces its placeholder the next time the game is built.
No code change is needed. The list in code is `fogline/src/data/catArt.ts`.

**Style for all of them:** painted, like the gun and monster pictures already in the game.
Moody dusk and night light, grey-green fog, warm rim light on the cats so they stand out.
Cats look like real cats (no human bodies), expressive but not cartoon-cute; the soldiers wear
small bits of gear. Monsters stay frightening. No laboratory look anywhere.

**Transparent background:** everything except the 1280×720 frames (cutscene, story moments,
title screen). Pivot is the point placed on the ground or centre (0.5, 1 = bottom centre).

## Opening cutscene (loaded first)

| Key | Size | Pivot | Transparent | What it shows |
| --- | --- | --- | --- | --- |
| `intro_1` | 1280×720 | 0.5, 0.5 | no | Night at the sandbag bunker in the rain; Juniper (small black-and-white tuxedo cat, red collar, brass bell) sits on the sandbags purring, a radio glowing beside her |
| `intro_2` | 1280×720 | 0.5, 0.5 | no | Close on Juniper: ears flat, fur up, staring into the dark field and hissing; the bell is still |
| `intro_3` | 1280×720 | 0.5, 0.5 | no | Wide valley at night: grey-green fog pouring over the hills, hundreds of glowing cat eyes in farm windows going out one by one |
| `intro_4` | 1280×720 | 0.5, 0.5 | no | A long clawed hand reaching out of the fog; Juniper being dragged away in a rusted cage, yowling, bell swinging |
| `intro_5` | 1280×720 | 0.5, 0.5 | no | Close-up of a gunner's gloved hands grabbing a rifle off the sandbags, rain on the barrel |
| `intro_6` | 1280×720 | 0.5, 0.5 | no | The bunker seen from the field, fog at its feet, one lamp burning: empty space at the top for the FOGLINE title |

## Story moments between acts

| Key | Size | Pivot | Transparent | What it shows |
| --- | --- | --- | --- | --- |
| `beat_bell` | 1280×720 | 0.5, 0.5 | no | End of Act 1: the fog line at dawn, a tiny brass bell glinting far off on the north road |
| `beat_collar` | 1280×720 | 0.5, 0.5 | no | Act 2: on a wet bridge, an open cage with Juniper's red collar and bell hooked on the bars |
| `beat_empty_cage` | 1280×720 | 0.5, 0.5 | no | Act 3: inside Meridian Station's cage hall, rows of opened cages and freed cats; one cage marked with a red tag stands empty |
| `beat_meow` | 1280×720 | 0.5, 0.5 | no | Act 4: the lighthouse radio room in a storm, the radio speaker lit, a ghost ship's lights out at sea |
| `beat_reunion_1` | 1280×720 | 0.5, 0.5 | no | Finale: the last cage on the mountain pass, Juniper inside, looking up |
| `beat_reunion_2` | 1280×720 | 0.5, 0.5 | no | Finale: the gunner kneeling, the cage door open, Juniper leaping into their arms |
| `beat_reunion_3` | 1280×720 | 0.5, 0.5 | no | Finale: sunrise over the cleared valley, the gunner and Juniper on the bunker, the cat soldiers around them |

## Cages and cats in battle

| Key | Size | Pivot | Transparent | What it shows |
| --- | --- | --- | --- | --- |
| `cage_closed` | 256×256 | 0.5, 1 | yes | Rusted iron cage seen from the front, padlock glowing faintly, two or three frightened cats inside |
| `cage_open` | 256×256 | 0.5, 1 | yes | The same cage with its door hanging open and the broken padlock on the ground, empty |
| `cage_gold` | 256×256 | 0.5, 1 | yes | A heavier cage with brass bars and a gold padlock, one soldier cat inside gripping the bars |
| `cage_carried` | 256×256 | 0.5, 1 | yes | The rusted cage strapped with chains for carrying on a monster's back, cats inside, seen from behind |
| `cat_run_a` | 128×96 | 0.5, 1 | yes | Ginger cat running full tilt toward the viewer, ears back, side view three quarters |
| `cat_run_b` | 128×96 | 0.5, 1 | yes | Grey tabby cat running full tilt toward the viewer, ears back |
| `cat_run_c` | 128×96 | 0.5, 1 | yes | Black cat running full tilt toward the viewer, ears back |
| `cat_run_d` | 128×96 | 0.5, 1 | yes | White cat with brown patches running full tilt toward the viewer |
| `cat_hide` | 128×96 | 0.5, 1 | yes | A cat crouched flat behind a rock, ears flat, eyes wide, hiding |
| `icon_cat` | 64×64 | 0.5, 0.5 | yes | Small HUD icon: a cat head silhouette in warm off-white, bold and readable at 24 px |

## Cat soldiers at the bunker windows

| Key | Size | Pivot | Transparent | What it shows |
| --- | --- | --- | --- | --- |
| `soldier_dot` | 256×320 | 0.5, 1 | yes | Patches: calico cat, welding goggles pushed up on her head, tool belt, a spanner in one paw; full figure, standing at a bunker window, seen from inside |
| `soldier_mara` | 256×320 | 0.5, 1 | yes | Ghost: lean white cat, one blue eye and one green, long rifle with a scope, hood of grey cloth; full figure, standing at a bunker window, seen from inside |
| `soldier_brick` | 256×320 | 0.5, 1 | yes | Meatball: huge orange tom, round as a barrel, belt-fed machine gun, ammo belts across his chest; full figure, standing at a bunker window, seen from inside |
| `soldier_kestrel` | 256×320 | 0.5, 1 | yes | Kestrel: sleek grey cat, flight helmet and goggles, red flight scarf, headset; full figure, standing at a bunker window, seen from inside |
| `soldier_rook` | 256×320 | 0.5, 1 | yes | Rook: black cat with an eyepatch, grenade bandolier, cool and calm; full figure, standing at a bunker window, seen from inside |
| `soldier_vesna` | 256×320 | 0.5, 1 | yes | Duchess: fluffy grey Persian with a pearl collar, mortar tube beside her, unimpressed look; full figure, standing at a bunker window, seen from inside |
| `soldier_diesel` | 256×320 | 0.5, 1 | yes | Diesel: scarred brown tabby tom, trucker cap, fingerless gloves, chewing a toothpick; full figure, standing at a bunker window, seen from inside |

## Portraits (Barracks, radio, results)

| Key | Size | Pivot | Transparent | What it shows |
| --- | --- | --- | --- | --- |
| `portrait_dot` | 256×256 | 0.5, 0.5 | yes | Patches: calico cat, welding goggles pushed up on her head, tool belt, a spanner in one paw; head and shoulders portrait, dark background |
| `portrait_mara` | 256×256 | 0.5, 0.5 | yes | Ghost: lean white cat, one blue eye and one green, long rifle with a scope, hood of grey cloth; head and shoulders portrait, dark background |
| `portrait_brick` | 256×256 | 0.5, 0.5 | yes | Meatball: huge orange tom, round as a barrel, belt-fed machine gun, ammo belts across his chest; head and shoulders portrait, dark background |
| `portrait_kestrel` | 256×256 | 0.5, 0.5 | yes | Kestrel: sleek grey cat, flight helmet and goggles, red flight scarf, headset; head and shoulders portrait, dark background |
| `portrait_rook` | 256×256 | 0.5, 0.5 | yes | Rook: black cat with an eyepatch, grenade bandolier, cool and calm; head and shoulders portrait, dark background |
| `portrait_vesna` | 256×256 | 0.5, 0.5 | yes | Duchess: fluffy grey Persian with a pearl collar, mortar tube beside her, unimpressed look; head and shoulders portrait, dark background |
| `portrait_diesel` | 256×256 | 0.5, 0.5 | yes | Diesel: scarred brown tabby tom, trucker cap, fingerless gloves, chewing a toothpick; head and shoulders portrait, dark background |
| `portrait_hale` | 256×256 | 0.5, 0.5 | no | Major Hale: old ginger tom, one torn ear, grey muzzle, green beret, head and shoulders, dark background |
| `portrait_varga` | 256×256 | 0.5, 0.5 | no | Varga the vet: Siamese cat, cream fur with dark points, blue eyes, round spectacles, head and shoulders, dark background |
| `portrait_juniper` | 256×256 | 0.5, 0.5 | yes | Juniper: small black-and-white tuxedo cat, red collar with a brass bell, head and shoulders, dark background |

## The Snatcher

| Key | Size | Pivot | Transparent | What it shows |
| --- | --- | --- | --- | --- |
| `snatcher` | 1024×1024 | 0.5, 1 | yes | The Snatcher: tall, thin fog creature with long arms and a hunched back carrying a chained cage; separate body parts on one sheet like the other monsters (head, torso, upper arm, forearm, hand, thigh, shin) |

## Gun truck

| Key | Size | Pivot | Transparent | What it shows |
| --- | --- | --- | --- | --- |
| `gun_truck` | 640×320 | 0.5, 1 | yes | Battered pickup truck seen from the side, a mounted machine gun in the bed, Diesel at the wheel, mud and dents |
| `view_truck_turret` | 1280×720 | 0.5, 0.5 | yes | First-person view from the truck bed: the turret ring and gun shield around the edges, the road and fog ahead in the middle (middle transparent) |

## Title screen

| Key | Size | Pivot | Transparent | What it shows |
| --- | --- | --- | --- | --- |
| `menu_bg_cats` | 1280×720 | 0.5, 0.5 | no | Title screen: the bunker at dusk, the cat soldiers on the sandbags, Meridian Station glowing in the fog on the hill behind |

The Snatcher sheet is cut into parts like the other monsters in `src/assets/puppets/`; it also
needs a rig file, which I make from the sheet once it arrives.

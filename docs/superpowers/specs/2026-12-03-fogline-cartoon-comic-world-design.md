# Fogline: one cartoon comic world — design

Date: 2026-12-03. Follows the cat-rescue overhaul (`2026-12-03-fogline-cat-rescue-design.md`), which this replaces where they disagree.

## Why

The user, after playing the cat-rescue build: "there is no coherence in the game and the story… you feel it's a mess and confusing, everything is apart." Three things broke it:

1. **Three art styles.** The battlefields, guns, monsters, menus and map are gritty painted pictures. The cats are flat cartoons. The cutscenes are comic panels.
2. **Two goals.** The story says "take the cats back". The battle says HOLD and "kill 12", with a small cage far off in the fog. Only 5 of 45 missions are actually rescues.
3. **A split story.** It arrives in pieces (comic pages, radio lines, briefs, act cards, endings), in two tones: grim military lines next to jokes. A human gunner fights beside cats with machine guns.

The user chose to pull everything into **one cartoon comic world**, with all art **drawn in code by Claude**. **The player is a cat.**

## Change (2026-12-03, during the slice)

The user, mid-build: "keep the same guns, same monsters and same environment, but change all the rest to fit the new story."

- **They stay as they are:**
  - the guns (first-person views and armory pictures);
  - the monsters (their puppets and pictures);
  - the battlefields (sky, ground, props, sandbags, bunker frame).
- **Everything else follows the cat story:**
  - menus, HUD and buttons;
  - speech bubbles, cats, cages and the squad;
  - cutscenes, the story text, the rescue goal and stars, fish tins, sound words, results and the map.
- **Where this section disagrees with the rest of the document, it wins.** In particular:
  - "No painted picture is left in the shipped game" no longer holds, for those three;
  - the scope rows for monsters, guns and battlefields are dropped.

## Goals

- **One look.** Every screen, sprite and cutscene is drawn in the same cartoon comic style. No painted picture is left in the shipped game.
- **One goal.** Every battle is a rescue: bring the cats home. Killing monsters is how you protect them, not the goal.
- **One voice.** The story is a comic adventure with real stakes and warmth, told by the same cast in the same places every time.
- **One cast.** Everyone is a cat. The monsters are fog creatures that steal cats.

## Non-goals

- No new mechanics beyond making the rescue the goal. Controls stay as they are: instant aim, no aim assist.
- The campaign keeps its shape: 5 acts, 45 missions, side quests, Fog Surge, Last Stand.
- Monster behaviours and numbers stay the same; only their looks change.
- Saves stay compatible: ids are unchanged, and only display names change.

## Anti-goals (a failure even if it works)

- **Shipping a half-converted game.** No release mixes old painted pictures with new cartoon art.
- **Gore.** Monsters are spooky, not bloody. When hit they puff into fog, with comic sound words.
- **Text tutorials.** The no-tutorial rule still holds.
- **Cute without stakes.** Cats are in real danger, the fog is scary, and the tone stays an adventure, not a nursery.

## Approaches considered

| Approach | Trade-off | Chosen |
| --- | --- | --- |
| **Claude draws all art in code** | One hand gives one consistent style. Monsters become jointed puppets with real parts. Fast to change. Ceiling: flat cartoon, not illustration. | **Yes** |
| User or artist supplies pictures | Highest ceiling, but nothing looks done until about 100 pictures exist. | No |
| Image tool | Needs Blender connected and costs credits. Hard to keep one style across about 100 pictures. | No |

This replaces the saved rule "picture art only, no code-drawn guns or monsters". That rule existed because drawn art looked weak *beside* painted pictures. In a world that is all drawn, that reason is gone.

## The look (style guide)

- **Line:** bold ink outline on everything (about 3 px at 1280×720 for sprites, 6–8 px for panels), dark brown-black `#16120f`, round joins.
- **Colour:** flat fills with one shadow tone and one highlight tone per shape. A halftone dot layer stands in for soft shading.
  - World palette: dusk greens and teal fog, warm lamp yellow, brick red for danger.
  - Cats carry the warm colours: ginger, cream, tabby browns.
  - Monsters are cold fog-greys with glowing eyes.
- **Comic language everywhere:**
  - **Battle:** hits pop sound words (POW, BLAM, THWACK), freed cats give MEOW!, cages give CLANG!.
  - **Radio:** speech bubbles from a portrait, replacing the radio strip.
  - **Menus:** comic panels with gutters. Captions are yellow caption boxes.
- **Type:** a bold comic display face for titles and sound words, and a clean sans for UI. System fonts only, as the user chose before.
- **Reference sheet first:** a style page in the game (`?sheet=1`) shows every sprite at play size on one screen, for review.

## The player and the cast

- **Warden (player):** a scruffy grey tabby with a torn ear. In first person the screen shows Warden's paws on the gun.
- **Juniper:** Warden's friend, a tuxedo kitten with a red collar and brass bell. She is taken in the opening, and the whole campaign follows her trail.
- **Major Hale:** an old one-eared ginger commander cat. He gives the orders.
- **Varga:** a Siamese vet who knows the fog's old stories. She explains each monster.
- **The squad:** the seven cat soldiers already designed (Patches, Ghost, Meatball, Kestrel, Rook, Duchess, Diesel), redrawn to the style guide. They help from the bunker windows as now.
- **Monsters:** fog creatures that steal cats, with ids unchanged. Each existing type gets a cartoon design that keeps its silhouette role: the shambler is slow and bulky, the hound fast and low, the brute huge, and so on. Each is a code-drawn jointed puppet with its own idle, walk, attack, hit and death, keeping the saved puppet rule.

## The goal: every battle is a rescue

- **Win condition:** every mission's main goal is **bring N cats home** before the waves end.
- **Cages:** they arrive close enough to read clearly, between 18 and 35 m.
- **Monsters:** they go for the cages, as Snatchers do now. The bunker is attacked when no cage is left to steal.
- **Old objectives become each battle's twist and its third star:**
  - **Boss:** the boss carries the big cage.
  - **Protect / evacuate:** escort the cat convoy.
  - **Nests:** fog nests spawn Snatchers.
  - **Headshots / accuracy:** a star condition.
  - **Hold:** survive the storm while cages arrive.
- **Stars:**
  - 1 star: enough cats home.
  - 2 stars: every cat home.
  - 3 stars: the twist done.
- **HUD:**
  - Top centre: a big cat counter (`3/8`) with the cage marks.
  - Kills and wave sit small at the side.
- **Rewards:** paid in **fish tins** (the currency is renamed from "supplies" for display only; the save field is unchanged), mostly earned per cat home.
- **Results:** they lead with cats saved, as built in the last round.

## The story, in one voice and one place

- **Comic pages carry the story.** Each beat is a comic page:
  - between acts and at the five Juniper moments, as built in the last round;
  - each page has its own drawn scenes, one per caption, not one shared backdrop.
- **Battles use speech bubbles.** Every radio line becomes a bubble from a cast portrait (at most 70 characters, as now).
- **One tone.** Every brief, debrief, act card, ending and intel line is rewritten in the comic adventure voice: short, warm, with stakes. No grim military lines and no slapstick jokes.
- **No lab.** The no-"lab" rule and the existing story tests stay, extended to the new cast.

## Scope (what gets redrawn)

| Part | Count today | In the new world |
| --- | --- | --- |
| Monster types | 17 ids, 8 picture puppets | 17 code-drawn cartoon puppets |
| Guns (first-person, with Warden's paws, plus armory tiles) | 7 | 7 |
| Battlefields | 12 places (+ `lab`, unused) | 12 cartoon backdrops |
| Screens | 15 scenes | all restyled to comic panels |
| Map | 5 act maps | 5 comic-style maps |
| Cutscene pages | 6 intro + 15 beat frames | 21 drawn scenes |
| Cats, cages, squad | designed last round | redrawn to the style guide |

## Order of work

**1. Vertical slice: Act 1, missions 1–3, in the new world, end to end.**
- Warden's paws with the service rifle and the M4.
- The farm, orchard and station backdrops.
- Shambler, brute, hound and Snatcher puppets.
- Cages and cats, the rescue-first HUD, speech bubbles, the opening comic pages, results.
- **The user reviews the slice before anything else is redrawn.** This is the point to change the look cheaply.

**2. Rest of the campaign, after the slice is approved:**
- all monsters and guns;
- all battlefields and maps;
- menus, HQ, armory, workshop, barracks;
- story rewrite and all cutscene scenes.

**3. Remove the old painted pictures, check download size and boot time, then release.** Release only when the user asks.

## Constraints

- **Boot time:** drawn textures are made at boot. Budget: no slower than today's about 4 s on desktop. Each act's art is drawn when it is first needed.
- **Download size:** removing the painted pictures (about 5 MB) shrinks the CrazyGames zip. The target is under 5 MB.
- **Phones:** sprites are drawn at 1× game resolution; no per-frame canvas drawing in battle.
- **Tests:**
  - every monster, gun and place has a design;
  - every mission's main goal is cats home;
  - the story tests extend to the new cast and voice.

## Left to the builder

- Exact palettes per act.
- The puppet part shapes and rigs.
- Sound-word choice per weapon.
- Layout details of each restyled screen, within the style guide.
- Which old objective maps to which twist, mission by mission. Rule: keep what that mission was about.

Calls Claude made (open to change):
- the currency name "fish tins";
- the star rules;
- the cast designs (Hale ginger and one-eared, Varga Siamese);
- the 18–35 m cage range;
- slice first.

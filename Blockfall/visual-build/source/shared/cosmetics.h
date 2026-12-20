// Cosmetic catalog, coin rewards and daily challenges: the ONE place for prices, rarities and reward numbers.
// Cosmetics never change gameplay: they are only drawn (client/src/render/cosmetics_draw.cpp).
// The page (web/shop.js) reads this catalog as JSON through bf_catalog() (client/src/platform/browser.cpp).
//
// Equipped cosmetics travel inside Look (shared/look.h, parts LookCSkin..LookCTomb) as numeric ids
// (0 = none, 1..N = index into the category list below + 1).
#pragma once

namespace bf {

enum CosCat : int { CosSkin = 0, CosHat, CosFace, CosBack, CosWeapon, CosTrail, CosTomb, CosCatCount };
enum Rarity : int { RarCommon = 0, RarRare, RarEpic, RarLegendary };

struct Cosmetic {
  const char* key;    // stable save id, e.g. "skin_lava" (never rename: saves store it)
  const char* name;
  int rarity;         // Rarity
  int price;          // coins
  bool animated;      // custom animation / effect (only Epic and Legendary are animated)
  const char* desc;   // one short line for the shop
};

// ---- character skins (outfits) ----
inline constexpr Cosmetic kSkins[] = {
    {"skin_sky", "Sky Runner", RarCommon, 150, false, "Breezy blue top, clean white trousers."},
    {"skin_forest", "Forest Scout", RarCommon, 150, false, "Moss greens and trail-worn browns."},
    {"skin_sunset", "Sunset Hoodie", RarCommon, 200, false, "Warm orange hoodie fading into purple."},
    {"skin_arctic", "Arctic", RarCommon, 200, false, "Snow white with frosty blue trim."},
    {"skin_midnight", "Midnight", RarCommon, 250, false, "Deep navy and black, for night owls."},
    {"skin_robot", "Robot Chassis", RarRare, 600, false, "Riveted steel plates and a chest light."},
    {"skin_ninja", "Shadow Ninja", RarRare, 600, false, "Black wraps tied with a red sash."},
    {"skin_astro", "Astronaut", RarRare, 700, false, "White space suit with a control panel."},
    {"skin_knight", "Knight Armor", RarRare, 750, false, "Polished plate armor and a blue tabard."},
    {"skin_pirate", "Pirate Captain", RarRare, 800, false, "Red long coat with gold buttons."},
    {"skin_lava", "Lava Golem", RarEpic, 1800, true, "Cracked rock with magma glowing through."},
    {"skin_neon", "Neon Pulse", RarEpic, 2000, true, "Black suit with cyan and pink lines that pulse."},
    {"skin_rainbow", "Rainbow Rush", RarEpic, 2200, true, "Stripes that cycle through every colour."},
    {"skin_galaxy", "Galaxy", RarLegendary, 4500, true, "A night sky with twinkling stars and stardust."},
    {"skin_storm", "Storm Elemental", RarLegendary, 5000, true, "Crackling electric body that throws sparks."},
};
// ---- hats ----
inline constexpr Cosmetic kHats[] = {
    {"hat_beanie", "Cozy Beanie", RarCommon, 150, false, "Knitted, with a bobble on top."},
    {"hat_party", "Party Cone", RarCommon, 180, false, "Every round is a party."},
    {"hat_chef", "Chef Hat", RarCommon, 220, false, "Tall, white and very serious."},
    {"hat_tophat", "Top Hat", RarRare, 550, false, "Black silk with a red band."},
    {"hat_pirate", "Pirate Tricorn", RarRare, 650, false, "With a little skull badge."},
    {"hat_viking", "Viking Helm", RarRare, 700, false, "Steel dome and two big horns."},
    {"hat_propeller", "Propeller Cap", RarEpic, 1600, true, "The propeller spins faster when you move."},
    {"hat_wizard", "Wizard Hat", RarEpic, 2000, true, "Starry purple cone that sheds sparkles."},
    {"hat_halo", "Halo", RarLegendary, 4000, true, "A glowing ring floating above your head."},
    {"hat_crown", "Royal Crown", RarLegendary, 4800, true, "Gold crown whose gems glint and sparkle."},
};
// ---- face accessories ----
inline constexpr Cosmetic kFaces[] = {
    {"face_shades", "Cool Shades", RarCommon, 150, false, "Black sunglasses with a white shine."},
    {"face_scarf", "Striped Scarf", RarCommon, 200, false, "Red and white, wrapped twice."},
    {"face_mask", "Ninja Mask", RarRare, 600, false, "Covers the lower face; eyes only."},
    {"face_visor", "Cyber Visor", RarEpic, 1700, true, "A scanning light sweeps across the visor."},
};
// ---- back accessories ----
inline constexpr Cosmetic kBacks[] = {
    {"back_pack", "Adventure Pack", RarRare, 550, false, "A sturdy backpack with a bedroll."},
    {"back_cape", "Hero Cape", RarEpic, 1800, true, "A red cape that waves as you run."},
    {"back_jetpack", "Jetpack", RarEpic, 2200, true, "Twin thrusters with flickering flames (just for show)."},
    {"back_wings", "Angel Wings", RarLegendary, 4200, true, "Feathered wings that slowly flap."},
    {"back_pet", "Pet Orb", RarLegendary, 5000, true, "A tiny glowing buddy that orbits you."},
};
// ---- weapon skins (all held items) ----
inline constexpr Cosmetic kWeapons[] = {
    {"wpn_camo", "Jungle Camo", RarCommon, 200, false, "Greens and browns for every item."},
    {"wpn_candy", "Candy Stripe", RarCommon, 250, false, "Pink, white and mint, like sweets."},
    {"wpn_gold", "Gold Plated", RarRare, 700, false, "Every item turned to shiny gold."},
    {"wpn_frost", "Frost Chrome", RarRare, 750, false, "Icy blue chrome finish."},
    {"wpn_neon", "Neon Pulse", RarEpic, 1800, true, "Dark finish with glowing lines that pulse."},
    {"wpn_lava", "Molten Lava", RarEpic, 2100, true, "Black rock with flowing magma."},
    {"wpn_galaxy", "Galaxy Shimmer", RarLegendary, 4500, true, "A shifting cosmic colour sweep."},
};
// ---- trails and auras ----
inline constexpr Cosmetic kTrails[] = {
    {"trail_sparkle", "Sparkle Dust", RarEpic, 1500, true, "Golden sparkles follow your steps."},
    {"trail_bubble", "Bubble Stream", RarEpic, 1600, true, "Little soap bubbles drift behind you."},
    {"trail_flame", "Flame Trail", RarEpic, 2000, true, "Your footsteps leave small flames."},
    {"trail_rainbow", "Rainbow Ribbon", RarLegendary, 4000, true, "A rainbow ribbon streams behind you."},
    {"trail_lightning", "Lightning Aura", RarLegendary, 5000, true, "Electric sparks crackle around you."},
};
// ---- elimination tombstones (placed where YOUR victims fall) ----
inline constexpr Cosmetic kTombs[] = {
    {"tomb_classic", "Classic Grave", RarCommon, 150, false, "A rounded stone with R.I.P."},
    {"tomb_cross", "Wooden Cross", RarCommon, 200, false, "Two planks and a little flower."},
    {"tomb_gold", "Golden Monument", RarRare, 650, false, "A gold obelisk for a worthy rival."},
    {"tomb_coffin", "Cartoon Coffin", RarRare, 700, false, "A wobbly coffin, lid slightly open."},
    {"tomb_skull", "Giant Skull", RarEpic, 1800, true, "Rises from the ground; eyes glow, smoke curls."},
    {"tomb_crystal", "Crystal Shard", RarEpic, 2000, true, "A spinning crystal that pulses with light."},
    {"tomb_vortex", "Gravity Vortex", RarLegendary, 4500, true, "Emerges from a purple gravity vortex."},
};

struct CosCatInfo { const char* key; const char* name; const Cosmetic* list; int count; };
inline const CosCatInfo& GetCosCat(int c) {
  static const CosCatInfo k[CosCatCount] = {
      {"skin", "Skins", kSkins, int(sizeof(kSkins) / sizeof(kSkins[0]))},
      {"hat", "Hats", kHats, int(sizeof(kHats) / sizeof(kHats[0]))},
      {"face", "Face", kFaces, int(sizeof(kFaces) / sizeof(kFaces[0]))},
      {"back", "Back", kBacks, int(sizeof(kBacks) / sizeof(kBacks[0]))},
      {"wpn", "Item Skins", kWeapons, int(sizeof(kWeapons) / sizeof(kWeapons[0]))},
      {"trail", "Trails", kTrails, int(sizeof(kTrails) / sizeof(kTrails[0]))},
      {"tomb", "Tombstones", kTombs, int(sizeof(kTombs) / sizeof(kTombs[0]))},
  };
  return k[(c >= 0 && c < CosCatCount) ? c : 0];
}
// id 1..count -> entry (nullptr for 0 / out of range)
inline const Cosmetic* GetCosmetic(int cat, int id) {
  const CosCatInfo& c = GetCosCat(cat);
  return (id >= 1 && id <= c.count) ? &c.list[id - 1] : nullptr;
}

// ---- coin rewards (computed by the match server at the end of a round, never by the client) ----
struct CoinRules {
  int finish = 20;          // took part in the round from its start and it lasted at least minRoundSec
  float minRoundSec = 40;   // shorter rounds (restart votes, instant wins) pay nothing
  float surviveStep = 10;   // +1 coin per this many seconds alive in the live round
  int surviveCap = 30;
  int perKill = 10;         // credited eliminations of other players (not self, not gas, not disconnects)
  int killCap = 5;          // at most this many paid kills per round
  int win = 50;
  int milestone = 10;       // survived the first gas wave above the gas
  int tutorial = 150;       // one-time starter coins for finishing the training (enough for a Common item)
};
inline constexpr CoinRules kCoins{};

// ---- daily challenges: 3 a day, chosen from the UTC date (same set for everyone that day) ----
enum ChalStat : int {
  StatPushes = 0,   // pushed / knocked back an opponent with an item or a hit
  StatItems,        // different items used in ONE match (progress = best match)
  StatAlive,        // seconds alive in live rounds (sum)
  StatPlaced,       // blocks placed
  StatKills,        // eliminations
  StatAirbag,       // saved by the emergency airbag
  StatWins,
  StatDug,          // blocks broken
  StatPickups,      // items picked up from the ground
  StatMatches,      // rounds finished
  StatCount
};
struct Challenge { const char* text; int stat; int target; int reward; bool best; };
inline constexpr Challenge kChallenges[] = {
    {"Push 5 opponents", StatPushes, 5, 80, false},
    {"Use 3 different items in one match", StatItems, 3, 60, true},
    {"Survive 5 minutes in total", StatAlive, 300, 100, false},
    {"Build 20 blocks", StatPlaced, 20, 60, false},
    {"Eliminate 2 opponents", StatKills, 2, 100, false},
    {"Get saved by an Emergency Airbag", StatAirbag, 1, 120, false},
    {"Win a match", StatWins, 1, 150, false},
    {"Break 30 blocks", StatDug, 30, 60, false},
    {"Pick up 5 items from the ground", StatPickups, 5, 60, false},
    {"Finish 3 matches", StatMatches, 3, 80, false},
};
inline constexpr int kChallengeCount = int(sizeof(kChallenges) / sizeof(kChallenges[0]));
inline constexpr int kDailyCount = 3;
inline constexpr float kTombstoneLife = 12.0f;   // seconds an elimination tombstone stays (render only, no collision)

}  // namespace bf

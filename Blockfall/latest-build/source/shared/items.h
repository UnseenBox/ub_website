// Items, buffs and the random item table. Shared by server (authority) and client (HUD, prediction).
#pragma once
#include <cstdint>

namespace bf {

enum ItemType : int {
  ItemNone = 0,      // empty hand: punch
  ItemBlocks,        // building blocks (count = blocks)
  ItemSword,         // melee, strong
  ItemPistol,        // hitscan, count = rounds left (no reload; gone when empty)
  ItemKnockStick,    // melee, tiny damage, huge knockback
  ItemGrenade,       // thrown, bounces, fuse, explodes (also breaks built blocks)
  ItemShockBomb,     // thrown, explodes on impact, huge knockback, little damage
  ItemSnowball,      // thrown, impact, small damage + push
  ItemWarpOrb,       // thrown, teleports the thrower to where it lands
  ItemApple,         // heal +20
  ItemMedkit,        // heal +60
  ItemSpeedPotion,   // buff: faster movement
  ItemJumpPotion,    // buff: higher jumps
  ItemFeatherPotion, // buff: slow falling, no fall damage
  ItemShieldPotion,  // buff: take half damage
  ItemStrengthPotion,// buff: stronger melee hits and knockback
  ItemShovel,        // tool: mines blocks (terrain, built blocks, crates); everyone gets one
  ItemBow,           // ranged: shoots arrows, count = arrows left
  // ---- physics items (2026-12 identity update) ----
  ItemGustCannon,    // wind blast cone: pushes + lifts players, bubbles, thrown things; recoil in the air
  ItemBubbleCannon,  // one big floating bubble per shot; jump into it to ride it upward
  ItemGravityGun,    // grab one player-built block (rips it out), launch it; count = launches
  ItemPogo,          // equipment: landing bounces you back up, harder falls bounce higher, no fall damage
  ItemTowerCharge,   // stick it on a block: 3 s fuse, destroys built blocks around it, tower collapses
  ItemSlimeBall,     // thrown: makes a slippery slime patch where it lands
  ItemAirbag,        // passive, rare: saves you once from a deadly fall (inflates a cushion under you)
  ItemGravityOrb,    // thrown: a gravity well that pulls players and loose things to its center
  ItemReinforced,    // reinforced building blocks (count = blocks)
  ItemAnchor,        // anchor blocks: hold up a loose structure for a few seconds
  ItemCount
};

enum ItemCategory : int { CatNone, CatBuild, CatAttack, CatThrow, CatHeal, CatBuff, CatTool };

enum Buff : int { BuffSpeed = 0, BuffJump, BuffFeather, BuffShield, BuffStrength, BuffCount };

struct ItemInfo {
  const char* name;
  ItemCategory cat;
  int maxStack;
  int buff;           // Buff index for potions, -1 otherwise
  uint8_t r, g, b;    // main color for icons / models
};

inline const ItemInfo& GetItemInfo(int t) {
  static const ItemInfo kInfo[ItemCount] = {
      {"Fists", CatNone, 1, -1, 230, 190, 150},
      {"Blocks", CatBuild, 64, -1, 214, 160, 92},
      {"Sword", CatAttack, 1, -1, 200, 210, 225},
      {"Pistol", CatAttack, 36, -1, 70, 70, 80},
      {"Knock Stick", CatAttack, 1, -1, 160, 110, 60},
      {"Grenade", CatThrow, 8, -1, 70, 110, 50},
      {"Shock Bomb", CatThrow, 4, -1, 70, 170, 255},
      {"Snowball", CatThrow, 16, -1, 240, 248, 255},
      {"Warp Orb", CatThrow, 4, -1, 170, 80, 230},
      {"Apple", CatHeal, 8, -1, 220, 40, 40},
      {"Medkit", CatHeal, 4, -1, 245, 245, 245},
      {"Speed Potion", CatBuff, 4, BuffSpeed, 80, 220, 255},
      {"Jump Potion", CatBuff, 4, BuffJump, 120, 255, 120},
      {"Feather Potion", CatBuff, 4, BuffFeather, 255, 255, 200},
      {"Shield Potion", CatBuff, 4, BuffShield, 160, 170, 190},
      {"Strength Potion", CatBuff, 4, BuffStrength, 255, 90, 60},
      {"Shovel", CatTool, 1, -1, 150, 150, 160},
      {"Bow", CatAttack, 32, -1, 150, 100, 50},
      {"Gust Cannon", CatAttack, 8, -1, 70, 190, 255},
      {"Bubble Cannon", CatTool, 4, -1, 190, 120, 255},
      {"Gravity Gun", CatTool, 8, -1, 255, 196, 40},
      {"Pogo Stick", CatTool, 1, -1, 240, 70, 50},
      {"Tower Charge", CatThrow, 2, -1, 225, 45, 40},
      {"Slime Ball", CatThrow, 6, -1, 120, 230, 40},
      {"Emergency Airbag", CatHeal, 1, -1, 255, 200, 40},
      {"Gravity Orb", CatThrow, 2, -1, 150, 60, 230},
      {"Reinforced Blocks", CatBuild, 32, -1, 150, 150, 160},
      {"Anchor Block", CatBuild, 4, -1, 60, 220, 240},
  };
  return kInfo[(t >= 0 && t < ItemCount) ? t : 0];
}

// One short line shown when you get the item (what it is for, in a few words).
inline const char* ItemTagline(int t) {
  switch (t) {
    case ItemBlocks: return "Build up!";
    case ItemSword: return "Strong hits up close";
    case ItemPistol: return "Shoot from afar";
    case ItemKnockStick: return "Knock them off!";
    case ItemGrenade: return "Boom! Breaks towers";
    case ItemShockBomb: return "Blast them away!";
    case ItemSnowball: return "A little push";
    case ItemWarpOrb: return "Teleport where it lands";
    case ItemApple: case ItemMedkit: return "Heal up";
    case ItemSpeedPotion: return "Run faster";
    case ItemJumpPotion: return "Jump higher";
    case ItemFeatherPotion: return "Fall softly";
    case ItemShieldPotion: return "Take half damage";
    case ItemStrengthPotion: return "Hit harder";
    case ItemShovel: return "Dig for blocks";
    case ItemBow: return "Shoot arrows";
    case ItemGustCannon: return "Push your enemies!";
    case ItemBubbleCannon: return "Float & escape!";
    case ItemGravityGun: return "Grab & throw!";
    case ItemPogo: return "Bounce higher!";
    case ItemTowerCharge: return "Blast their tower!";
    case ItemSlimeBall: return "Make them slip!";
    case ItemAirbag: return "Survive the fall!";
    case ItemGravityOrb: return "Pull them in!";
    case ItemReinforced: return "Build stronger!";
    case ItemAnchor: return "Hold it up!";
    default: return "";
  }
}
// Block cell value an item places (0 = the item does not place blocks).
inline int PlacedCell(int item) {
  return item == ItemBlocks ? 3 : item == ItemReinforced ? 12 : item == ItemAnchor ? 13 : 0;
}

inline const char* BuffName(int b) {
  static const char* kNames[BuffCount] = {"Speed", "Jump", "Feather", "Shield", "Strength"};
  return (b >= 0 && b < BuffCount) ? kNames[b] : "?";
}

// Random drop table: each entry is (item, count, weight). The server picks one entry per player per drop.
struct DropEntry { int item, count, weight; };
// Weights sum to 106. Physics items are the core of the pool (~43%), building ~26%, classic weapons ~19%.
// The knock stick, snowball and shock bomb overlap with the Gust Cannon, so they are rare now.
constexpr DropEntry kDropTable[] = {
    {ItemBlocks, 16, 14}, {ItemBlocks, 32, 5}, {ItemReinforced, 8, 6}, {ItemAnchor, 2, 3},          // build   28
    {ItemGustCannon, 6, 9}, {ItemBubbleCannon, 2, 6}, {ItemGravityGun, 5, 6}, {ItemPogo, 1, 6},     // physics 46
    {ItemTowerCharge, 1, 6}, {ItemSlimeBall, 3, 6}, {ItemAirbag, 1, 2}, {ItemGravityOrb, 1, 5},
    {ItemSword, 1, 4},    {ItemPistol, 12, 2},  {ItemKnockStick, 1, 2}, {ItemBow, 8, 2},             // classic 20
    {ItemGrenade, 2, 3},  {ItemShockBomb, 1, 2}, {ItemSnowball, 8, 2}, {ItemWarpOrb, 1, 3},
    {ItemApple, 2, 4},    {ItemMedkit, 1, 2},                                                        // heal     6
    {ItemSpeedPotion, 1, 1}, {ItemJumpPotion, 1, 1}, {ItemFeatherPotion, 1, 2},                      // buff     6
    {ItemShieldPotion, 1, 1}, {ItemStrengthPotion, 1, 1},
};
constexpr int kDropTableSize = int(sizeof(kDropTable) / sizeof(kDropTable[0]));

// Loot crates (on the ground inside the pillar circle): one good item each.
constexpr DropEntry kCrateLoot[] = {
    {ItemBow, 16, 6},      {ItemPistol, 24, 6},     {ItemGrenade, 3, 4},  {ItemMedkit, 2, 4},
    {ItemShieldPotion, 2, 3}, {ItemShockBomb, 2, 3}, {ItemWarpOrb, 2, 3}, {ItemSword, 1, 3},
    {ItemBlocks, 64, 3},   {ItemReinforced, 16, 3}, {ItemGravityOrb, 2, 3}, {ItemTowerCharge, 2, 3},
    {ItemAirbag, 1, 1},
};

// Inventory
constexpr int kInvSlots = 9;
struct InvSlot { int item = ItemNone, count = 0; };

// Movement modifiers from buffs / round state (applied identically by server and client prediction).
struct MoveMods {
  float speed = 1.0f;     // horizontal speed multiplier
  float jump = 1.0f;      // jump velocity multiplier
  float maxFall = 0.0f;   // > 0: cap on falling speed (feather)
  bool frozen = false;    // countdown: no movement or jumping
  bool noControl = false; // knocked (stagger) or ragdoll: inputs are ignored, the body keeps its momentum
  float bounce = 0.0f;    // > 0: ragdoll restitution when hitting a surface
  bool pogo = false;      // holding the pogo stick: landings bounce
  float traction = 1.0f;  // ground grip (slime: ~0.06 = sliding)
};

}  // namespace bf

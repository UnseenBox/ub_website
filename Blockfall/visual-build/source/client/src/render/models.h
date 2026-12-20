// Procedural low-poly models: blocky humanoid players, first-person item view models, thrown projectiles.
// Pure drawing code: raylib + rlgl only, no textures, no shaders, no per-frame allocation.
// Item ids are the ItemType values from items.h (ItemNone = empty hand).
#pragma once
#include "items.h"
#include "look.h"
#include "raylib.h"

namespace bf::gfx {

// Distinct readable color for each of the 10 player color slots (0..9).
Color SlotColor(int slot);

// Cosmetic palettes (index = option of the matching LookPart, see shared/look.h).
Color SkinColor(int i);
Color HairColor(int i);
Color ShirtColor(int i);
Color PantsColor(int i);
Color ShoeColor(int i);

struct HumanoidPose {
  Vector3 feet{0, 0, 0};   // world position of the feet (bottom center of the 0.6 x 1.8 x 0.6 body box)
  float yaw = 0;           // radians; 0 faces -Z, positive turns toward -X (counter-clockwise from above)
  float pitch = 0;         // radians; head/arm aim, positive looks up
  float walkPhase = 0;     // radians, advances with distance walked (drives leg/arm swing)
  float walkAmount = 0;    // 0 standing .. 1 full stride
  int held = ItemNone;     // ItemType in the right hand (ItemNone = empty fist)
  float actionT = -1;      // 0..1 progress of the current use animation (swing/shot/throw/drink/eat), <0 none
  int slot = 0;            // color slot
  float hurtFlash = 0;     // 0..1, tints the body red when > 0
  bool dead = false;       // draw lying flat on the ground
  unsigned buffs = 0;      // bit (1 << Buff) set for each active buff (visual aura)
  Look look;               // body type, skin, hair, hat, shirt, pants, shoes
  float ragdoll = 0;       // 0..1: knocked off the feet (limbs flail, body tumbles)
  float tumble = 0;        // radians: tumble angle while ragdolling
  int grabbed = 0;         // gravity gun: cell value of the held block (0 none)
  float time = 0;          // seconds (item glow / blink animation)
};
void DrawHumanoid(const HumanoidPose& p);

// First-person view model. Called inside BeginMode3D() with a dedicated view-space camera:
// position (0,0,0), target (0,0,-1), up (0,1,0), fovy 70, perspective.
// So +X is screen right, +Y screen up, -Z forward. Draw the item in the lower right (around x 0.3, y -0.28, z -0.55).
struct ViewModelState {
  int held = ItemNone;     // ItemType held (ItemNone: just the fist)
  float actionT = -1;      // 0..1 progress of the use animation, <0 idle
  float equipT = 1;        // 0..1 raise animation after switching items (0 = just switched, hidden below)
  float bobPhase = 0;      // radians, walking bob
  float bobAmount = 0;     // 0..1
  bool muzzleFlash = false;// draw a bright flash at the pistol muzzle this frame
  int slot = 0;            // player color slot
  Look look;               // sleeve = shirt color, hand = skin
  int grabbed = 0;         // gravity gun: cell value of the held block (0 none)
  float time = 0;          // seconds (glow animation)
};
void DrawViewModel(const ViewModelState& s);

// A thrown projectile in the world. kind = ItemGrenade, ItemShockBomb, ItemSnowball or ItemWarpOrb.
// t = seconds since thrown (spin, blinking lights, pulsing glow).
void DrawProjectileWorld(int kind, Vector3 pos, float t, int block = 0);
// A physics item model (gust cannon ... anchor block) at the origin, barrel along -Z (for HUD-free previews).
void DrawItemModel(int item, float t);

}  // namespace bf::gfx

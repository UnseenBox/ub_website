// Drawing of the shop cosmetics (shared/cosmetics.h): outfits, hats, face and back accessories, item skins and
// elimination tombstones. Pure raylib + rlgl drawing, no allocation. Purely visual: nothing here touches gameplay.
// Frames used (same as DrawHumanoid in models.cpp):
//   body frame: origin at the feet, -Z = the way the character faces, +Z = its back, torso y 0.75..1.40
//   head frame: origin at the neck pivot (body y 1.40), head cube y -0.05..0.40, face on the -Z side (z -0.225)
#pragma once
#include "raylib.h"

namespace bf::gfx {

struct Outfit { Color shirt, accent, pants, shoe; };
// Colors of outfit `id` (CosSkin id, 1..) at time t; false for 0 / unknown (keep the character-creator colors).
bool OutfitColors(int id, float t, Outfit& o);
// Extra outfit details on the torso and legs (body frame). torsoW = torso width.
void DrawOutfitDetails(int id, float t, float torsoW);
// true when hat `id` covers the hair on top of the head
bool CosHatCoversTop(int id);
void DrawCosHat(int id, float t, float moving, Color team);   // head frame
void DrawCosFace(int id, float t);                            // head frame
void DrawCosBack(int id, float t, float moving, float torsoW); // body frame; moving 0..1 (cape / wings react)

// Item skin: every cube of a held item passes its color through this while a skin is active.
void SetItemSkin(int id, float t);   // 0 = off
int ItemSkin();
Color ItemSkinColor(Color c);

// Elimination tombstone at pos (feet level), age seconds since it appeared, life = total seconds.
// id: 1.. = CosTomb ids, 0 = plain default stone, -1 = environmental marker (no killer).
void DrawTombstone(int id, Vector3 pos, float yaw, float age, float life);

// Color helpers shared with the trail particles
Color Hue(float h, float s = 0.85f, float v = 1.0f);   // h in turns (0..1)

}  // namespace bf::gfx

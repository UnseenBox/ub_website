// Picture language of the HUD: glyphs, key caps, an animated mouse and arrows. Everything is drawn with raylib 2D
// shapes (no textures), so it stays sharp at every size. The HUD says things with these instead of sentences.
#pragma once
#include "raylib.h"

namespace bf::ui {

enum Glyph : int {
  GlyphNone = 0,
  GlyphTrophy, GlyphSkull, GlyphPerson, GlyphPersonEmpty, GlyphClock, GlyphGas, GlyphGift, GlyphCheck, GlyphCross,
  GlyphRestart, GlyphEye, GlyphLock, GlyphGlobe, GlyphRobot, GlyphFall, GlyphVoid, GlyphStars, GlyphHeart,
  GlyphMove, GlyphJump, GlyphSprint, GlyphThrow, GlyphPlus, GlyphMinus, GlyphNoSignal, GlyphSlots, GlyphUp,
  GlyphCount
};

// Icon codes shared by the feed and the big center messages: an ItemType (1..99) or kGlyphBase + Glyph.
constexpr int kGlyphBase = 1000;
constexpr int GlyphCode(Glyph g) { return kGlyphBase + int(g); }

// Glyph centered at (cx, cy) inside a size x size square.
void DrawGlyph(int glyph, float cx, float cy, float size, Color c);
// Item icon or glyph, from an icon code.
void DrawIconCode(int code, float cx, float cy, float size, Color glyphColor, float alpha = 1.0f);

// Fat arrow; angle 0 = right, +90 deg = down (screen space, radians). size = length.
void DrawArrow(float cx, float cy, float angle, float size, Color fill, float alpha = 1.0f);

// Key cap centered at (cx, cy); h = height. press 0..1 pushes it down, lit = highlighted.
float KeyWidth(const char* label, float h);
void DrawKey(float cx, float cy, float h, const char* label, float press, bool lit, float alpha = 1.0f);
extern bool gAzerty;  // French keyboard: the cluster shows Z Q S D
// W A S D cluster; mask bits: 1 W, 2 A, 4 S, 8 D = keys to press now. h = height of one key.
void DrawWasd(float cx, float cy, float h, unsigned mask, float press, float alpha = 1.0f);

enum MouseBtn : int { MouseNone = 0, MouseLeft = 1, MouseRight = 2, MouseWheel = 3 };
// Mouse centered at (cx, cy), h = height; `button` glows and dips with press 0..1.
void DrawMouse(float cx, float cy, float h, int button, float press, float alpha = 1.0f);

// Progress ring, starts at the top, clockwise. frac 0..1.
void DrawProgressRing(float cx, float cy, float r, float thick, float frac, Color c, float alpha = 1.0f);

}  // namespace bf::ui

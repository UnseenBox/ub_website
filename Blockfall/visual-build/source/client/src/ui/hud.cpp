// hud.cpp - 2D HUD rendering for Blockfall (raylib 5.5).
// Implements bf::ui::DrawHud: crosshair, health, 9-slot inventory with item icons, buffs, round bar with the
// round clock, gas line, item pop-up, scores, kill feed, restart vote, controls card, center messages and the
// F3 debug overlay. Text uses the embedded HUD font (ui/font.h). Pure raylib 2D drawing, no heap allocation.

#include "hud.h"

#include <cmath>
#include <cstdio>

#include "constants.h"
#include "ui/font.h"
#include "ui/icons.h"

namespace bf::ui {
namespace {

// --- palette ---------------------------------------------------------------

// Per-slot player colors, index 0..9.
constexpr Color kSlotColors[10] = {
    {226, 54, 54, 255},    // 0 red
    {52, 104, 226, 255},   // 1 blue
    {52, 190, 86, 255},    // 2 green
    {242, 214, 58, 255},   // 3 yellow
    {242, 136, 40, 255},   // 4 orange
    {156, 74, 214, 255},   // 5 purple
    {46, 204, 208, 255},   // 6 cyan
    {238, 108, 186, 255},  // 7 pink
    {150, 218, 62, 255},   // 8 lime
    {232, 232, 224, 255},  // 9 white-ish
};

constexpr Color kPanelBg   = {16, 18, 36, 255};    // faded at draw time
constexpr Color kPanelEdge = {255, 255, 255, 255}; // faded at draw time
constexpr Color kGold      = {255, 204, 72, 255};
constexpr Color kMuted     = {176, 184, 214, 255};
constexpr Color kHpGreen   = {72, 214, 104, 255};
constexpr Color kHpYellow  = {246, 210, 64, 255};
constexpr Color kHpRed     = {236, 66, 60, 255};
constexpr Color kDamageRed = {210, 24, 24, 255};
constexpr float kItemIntervalHud = 30.0f;  // seconds between item drops (MatchConfig::itemInterval default)
// Names on dark panels: the player's color, lifted toward white so that blue and purple stay readable.
Color NameColor(Color c) {
  auto f = [](unsigned char v) { return (unsigned char)(v + (255 - v) * 0.45f); };
  return Color{f(c.r), f(c.g), f(c.b), c.a};
}

Color SlotColor(int slot) {
  if (slot < 0) slot = 0;
  if (slot > 9) slot = 9;
  return kSlotColors[slot];
}

// --- small math helpers ----------------------------------------------------

float Clamp01(float v) { return v < 0.0f ? 0.0f : (v > 1.0f ? 1.0f : v); }

// UI scale from the window size (height, limited by width so the 9-slot hotbar never runs into the health
// panel in narrow side-by-side windows), clamped so the HUD stays readable at any window.
float ScaleFor(int screenW, int screenH) {
  float s = (float)screenH / 720.0f;
  float sw = (float)screenW / 1150.0f;
  if (sw < s) s = sw;
  if (s < 0.75f) s = 0.75f;  // readable at the smallest CrazyGames frame (800 x 450)
  if (s > 2.0f) s = 2.0f;
  return s;
}

// --- drawing helpers -------------------------------------------------------

int MeasureText(const char* text, int size) { return FMeasure(text, (float)size); }

// Text with a soft drop shadow. The shadow alpha follows the text alpha so fading text leaves no ghost.
void TextShadow(const char* text, float x, float y, int size, Color col, float s) {
  float sh = (s < 1.5f) ? 1.0f : 2.0f;
  Color shadow = Fade(BLACK, 0.6f * ((float)col.a / 255.0f));
  FText(text, x + sh, y + sh, (float)size, shadow);
  FText(text, x, y, (float)size, col);
}

// Big text with a dark outline all around (titles over the 3D scene).
void TextOutlined(const char* text, float x, float y, int size, Color col, float s) {
  float o = (s < 1.2f ? 2.0f : 3.0f);
  Color dark = Fade(Color{14, 10, 30, 255}, 0.85f * ((float)col.a / 255.0f));
  for (int dy = -1; dy <= 1; ++dy)
    for (int dx = -1; dx <= 1; ++dx)
      if (dx || dy) FText(text, x + dx * o, y + dy * o, (float)size, dark);
  FText(text, x, y + o * 1.6f, (float)size, dark);
  FText(text, x, y, (float)size, col);
}

// Horizontally centered text with shadow.
void TextCentered(const char* text, float cx, float y, int size, Color col, float s) {
  int w = MeasureText(text, size);
  TextShadow(text, cx - (float)w * 0.5f, y, size, col, s);
}

// Dark translucent rounded panel with a faint light rim.
void Panel(Rectangle r, float alpha) {
  float rnd = 10.0f / (r.height < r.width ? r.height : r.width);
  if (rnd > 0.5f) rnd = 0.5f;
  DrawRectangleRounded(r, rnd, 8, Fade(kPanelBg, alpha));
  DrawRectangleRounded({r.x, r.y, r.width, r.height * 0.5f}, rnd * 2.0f > 1.0f ? 1.0f : rnd * 2.0f, 8,
                       Fade(WHITE, 0.035f * alpha / 0.6f));  // glassy top half
  DrawRectangleRoundedLinesEx(r, rnd, 8, 1.0f, Fade(kPanelEdge, 0.12f * alpha / 0.6f));
}

// Rounded progress bar with a dark trough and a two-tone fill.
void Bar(Rectangle r, float frac, Color fg) {
  frac = Clamp01(frac);
  DrawRectangleRounded(r, 0.5f, 6, Fade(BLACK, 0.45f));
  if (frac > 0.0f) {
    Rectangle fill = {r.x, r.y, r.width * frac, r.height};
    DrawRectangleRounded(fill, 0.5f, 6, fg);
    Color hi = {(unsigned char)(fg.r + (255 - fg.r) / 3), (unsigned char)(fg.g + (255 - fg.g) / 3),
                (unsigned char)(fg.b + (255 - fg.b) / 3), fg.a};
    DrawRectangleRounded({fill.x, fill.y, fill.width, fill.height * 0.45f}, 0.5f, 6, Fade(hi, 0.55f));
  }
}

Color ItemCol(int item) {
  const ItemInfo& i = GetItemInfo(item);
  return Color{i.r, i.g, i.b, 255};
}

// m:ss
void FormatClock(char* out, size_t n, float seconds) {
  int t = (int)std::ceil(seconds < 0.0f ? 0.0f : seconds);
  snprintf(out, n, "%d:%02d", t / 60, t % 60);
}

// --- debug overlay line builder --------------------------------------------

// Format debug line `idx` into `out`; used twice (measure pass + draw pass).
void DebugLine(const DebugInfo& d, int idx, char* out, int n) {
  switch (idx) {
    case 0:  snprintf(out, (size_t)n, "FPS: %d", d.fps); break;
    case 1:  snprintf(out, (size_t)n, "Tick rate: %d", d.tickRate); break;
    case 2:  snprintf(out, (size_t)n, "Snapshot rate: %d", d.snapRate); break;
    case 3:  snprintf(out, (size_t)n, "Player id: %d", d.playerId); break;
    case 4:  snprintf(out, (size_t)n, "Color: %d", d.slot + 1); break;
    case 5:  snprintf(out, (size_t)n, "Players: %d", d.players); break;
    case 6:
      if (d.pingMs < 0.0f) snprintf(out, (size_t)n, "Ping: n/a");
      else snprintf(out, (size_t)n, "Ping: %.0f ms", d.pingMs);
      break;
    case 7:  snprintf(out, (size_t)n, "Conn: %s", d.conn); break;
    case 8:  snprintf(out, (size_t)n, "Server tick: %u", d.serverTick); break;
    case 9:  snprintf(out, (size_t)n, "Pos: %.2f %.2f %.2f", d.pos[0], d.pos[1], d.pos[2]); break;
    case 10: snprintf(out, (size_t)n, "Vel: %.2f %.2f %.2f", d.vel[0], d.vel[1], d.vel[2]); break;
    case 11: snprintf(out, (size_t)n, "Ground: %s", d.onGround ? "yes" : "no"); break;
    case 12: snprintf(out, (size_t)n, "Pending inputs: %d", d.pendingInputs); break;
    case 13: snprintf(out, (size_t)n, "Reconcile err: %.3f", d.reconcileError); break;
    case 14: snprintf(out, (size_t)n, "Remote players: %d", d.remotePlayers); break;
    case 15: snprintf(out, (size_t)n, "Projectiles: %d", d.projectiles); break;
    case 16: snprintf(out, (size_t)n, "Chunks drawn: %d", d.chunksDrawn); break;
    case 17: snprintf(out, (size_t)n, "KB/s in: %.1f  out: %.1f", d.kbIn, d.kbOut); break;
    default: if (n > 0) out[0] = '\0'; break;
  }
}

constexpr int kDebugLines = 18;

}  // namespace

void DrawItemIcon(int item, float cx, float cy, float size) {
  const float u = size / 10.0f;  // icon unit: the icon spans about -4u..4u around the center
  const Color outline{30, 30, 34, 220};
  switch (item) {
    case ItemBlocks: {  // isometric cube: top, left, right faces
      Vector2 top = {cx, cy - 4.0f * u}, l = {cx - 3.6f * u, cy - 2.0f * u}, r = {cx + 3.6f * u, cy - 2.0f * u};
      Vector2 c = {cx, cy}, bl = {cx - 3.6f * u, cy + 2.2f * u}, br = {cx + 3.6f * u, cy + 2.2f * u}, b = {cx, cy + 4.2f * u};
      DrawTriangle(top, l, c, Color{236, 186, 118, 255});
      DrawTriangle(top, c, r, Color{236, 186, 118, 255});
      DrawTriangle(l, bl, b, Color{196, 140, 82, 255});
      DrawTriangle(l, b, c, Color{196, 140, 82, 255});
      DrawTriangle(c, b, br, Color{150, 100, 56, 255});
      DrawTriangle(c, br, r, Color{150, 100, 56, 255});
      DrawLineEx(top, l, 1.2f, outline); DrawLineEx(top, r, 1.2f, outline); DrawLineEx(l, bl, 1.2f, outline);
      DrawLineEx(r, br, 1.2f, outline); DrawLineEx(bl, b, 1.2f, outline); DrawLineEx(br, b, 1.2f, outline);
      DrawLineEx(c, b, 1.0f, outline); DrawLineEx(l, c, 1.0f, outline); DrawLineEx(r, c, 1.0f, outline);
      break;
    }
    case ItemSword:
      DrawLineEx({cx - 1.6f * u, cy + 1.6f * u}, {cx + 3.8f * u, cy - 3.8f * u}, 1.4f * u, Color{214, 220, 230, 255});
      DrawLineEx({cx - 3.0f * u, cy + 0.2f * u}, {cx - 0.2f * u, cy + 3.0f * u}, 1.1f * u, Color{230, 190, 60, 255});
      DrawLineEx({cx - 1.6f * u, cy + 1.6f * u}, {cx - 3.8f * u, cy + 3.8f * u}, 1.1f * u, Color{120, 80, 46, 255});
      break;
    case ItemPistol:
      DrawRectangleRec({cx - 3.8f * u, cy - 2.4f * u, 7.4f * u, 2.0f * u}, Color{80, 84, 92, 255});
      DrawRectangleRec({cx - 3.8f * u, cy - 2.4f * u, 2.2f * u, 5.8f * u}, Color{56, 58, 64, 255});
      DrawRectangleLinesEx({cx - 3.8f * u, cy - 2.4f * u, 7.4f * u, 2.0f * u}, 1.0f, outline);
      DrawRectangleRec({cx + 2.8f * u, cy - 3.2f * u, 0.6f * u, 0.8f * u}, Color{170, 170, 176, 255});
      break;
    case ItemKnockStick:
      DrawLineEx({cx - 3.6f * u, cy + 3.6f * u}, {cx + 2.0f * u, cy - 2.0f * u}, 1.1f * u, Color{150, 100, 56, 255});
      DrawCircle((int)(cx + 2.6f * u), (int)(cy - 2.6f * u), 1.8f * u, Color{250, 236, 150, 255});
      DrawCircle((int)(cx + 1.4f * u), (int)(cy - 3.4f * u), 1.2f * u, Color{255, 246, 180, 255});
      DrawCircle((int)(cx + 3.4f * u), (int)(cy - 1.4f * u), 1.2f * u, Color{240, 222, 130, 255});
      break;
    case ItemGrenade:
      DrawCircle((int)cx, (int)(cy + 0.8f * u), 3.2f * u, Color{62, 112, 66, 255});
      DrawCircle((int)(cx - 1.0f * u), (int)(cy - 0.2f * u), 1.0f * u, Fade(WHITE, 0.2f));
      DrawRectangleRec({cx - 1.0f * u, cy - 3.6f * u, 2.0f * u, 1.6f * u}, Color{150, 150, 150, 255});
      DrawRingLines({cx + 1.8f * u, cy - 3.0f * u}, 0.6f * u, 1.0f * u, 0, 360, 10, Color{200, 200, 200, 255});
      break;
    case ItemShockBomb:
      DrawCircle((int)cx, (int)cy, 3.8f * u, Color{70, 170, 255, 255});
      DrawCircleLines((int)cx, (int)cy, 3.8f * u, Color{190, 235, 255, 255});
      DrawLineEx({cx + 0.6f * u, cy - 3.0f * u}, {cx - 1.2f * u, cy + 0.2f * u}, 0.9f * u, WHITE);
      DrawLineEx({cx - 1.2f * u, cy + 0.2f * u}, {cx + 1.2f * u, cy}, 0.9f * u, WHITE);
      DrawLineEx({cx + 1.2f * u, cy}, {cx - 0.6f * u, cy + 3.0f * u}, 0.9f * u, WHITE);
      break;
    case ItemSnowball:
      DrawCircle((int)cx, (int)cy, 3.6f * u, Color{240, 248, 255, 255});
      DrawRing({cx, cy}, 2.6f * u, 3.6f * u, 30, 150, 12, Color{190, 215, 240, 255});
      DrawCircleLines((int)cx, (int)cy, 3.6f * u, Color{150, 180, 210, 255});
      break;
    case ItemWarpOrb:
      DrawCircle((int)cx, (int)cy, 3.8f * u, Color{170, 80, 230, 255});
      DrawRing({cx, cy}, 1.6f * u, 2.4f * u, 0, 250, 14, Color{255, 120, 255, 255});
      DrawCircle((int)cx, (int)cy, 0.8f * u, WHITE);
      break;
    case ItemApple:
      DrawCircle((int)(cx - 0.9f * u), (int)(cy + 0.8f * u), 2.8f * u, Color{220, 40, 40, 255});
      DrawCircle((int)(cx + 0.9f * u), (int)(cy + 0.8f * u), 2.8f * u, Color{220, 40, 40, 255});
      DrawCircle((int)(cx - 1.4f * u), (int)(cy - 0.2f * u), 0.8f * u, Fade(WHITE, 0.35f));
      DrawLineEx({cx, cy - 1.6f * u}, {cx + 0.4f * u, cy - 3.6f * u}, 0.7f * u, Color{110, 70, 36, 255});
      DrawEllipse((int)(cx + 1.6f * u), (int)(cy - 3.2f * u), 1.3f * u, 0.6f * u, Color{70, 170, 60, 255});
      break;
    case ItemMedkit:
      DrawRectangleRounded({cx - 4.0f * u, cy - 2.8f * u, 8.0f * u, 6.4f * u}, 0.25f, 6, Color{245, 245, 245, 255});
      DrawRectangleRoundedLines({cx - 4.0f * u, cy - 2.8f * u, 8.0f * u, 6.4f * u}, 0.25f, 6, Color{150, 150, 150, 255});
      DrawRectangleRec({cx - 2.4f * u, cy - 0.3f * u, 4.8f * u, 1.4f * u}, Color{214, 36, 36, 255});
      DrawRectangleRec({cx - 0.7f * u, cy - 2.0f * u, 1.4f * u, 4.8f * u}, Color{214, 36, 36, 255});
      break;
    case ItemSpeedPotion:
    case ItemJumpPotion:
    case ItemFeatherPotion:
    case ItemShieldPotion:
    case ItemStrengthPotion: {
      // round-bottom flask: liquid circle + neck + cork, then a tiny symbol
      DrawCircle((int)cx, (int)(cy + 1.2f * u), 3.0f * u, ItemCol(item));
      DrawCircleLines((int)cx, (int)(cy + 1.2f * u), 3.0f * u, Color{230, 236, 245, 255});
      DrawRectangleRec({cx - 0.9f * u, cy - 3.2f * u, 1.8f * u, 2.4f * u}, Color{220, 230, 240, 200});
      DrawRectangleRec({cx - 1.1f * u, cy - 4.2f * u, 2.2f * u, 1.2f * u}, Color{140, 96, 54, 255});
      const Color sym{30, 30, 40, 230};
      const float sy = cy + 1.2f * u;
      if (item == ItemSpeedPotion) {
        DrawLineEx({cx - 1.6f * u, sy - 1.0f * u}, {cx - 0.6f * u, sy}, 0.6f * u, sym);
        DrawLineEx({cx - 0.6f * u, sy}, {cx - 1.6f * u, sy + 1.0f * u}, 0.6f * u, sym);
        DrawLineEx({cx + 0.2f * u, sy - 1.0f * u}, {cx + 1.2f * u, sy}, 0.6f * u, sym);
        DrawLineEx({cx + 1.2f * u, sy}, {cx + 0.2f * u, sy + 1.0f * u}, 0.6f * u, sym);
      } else if (item == ItemJumpPotion) {
        DrawTriangle({cx, sy - 1.6f * u}, {cx - 1.4f * u, sy}, {cx + 1.4f * u, sy}, sym);
        DrawRectangleRec({cx - 0.4f * u, sy, 0.8f * u, 1.4f * u}, sym);
      } else if (item == ItemFeatherPotion) {
        DrawLineEx({cx - 1.4f * u, sy + 1.4f * u}, {cx + 1.4f * u, sy - 1.4f * u}, 0.4f * u, sym);
        DrawEllipse((int)(cx + 0.3f * u), (int)(sy - 0.3f * u), 0.7f * u, 1.4f * u, Fade(sym, 0.6f));
      } else if (item == ItemShieldPotion) {
        DrawRectangleRec({cx - 1.2f * u, sy - 1.4f * u, 2.4f * u, 1.6f * u}, sym);
        DrawTriangle({cx - 1.2f * u, sy + 0.2f * u}, {cx, sy + 1.6f * u}, {cx + 1.2f * u, sy + 0.2f * u}, sym);
      } else {
        DrawRectangleRec({cx - 0.35f * u, sy - 1.6f * u, 0.7f * u, 2.0f * u}, sym);
        DrawRectangleRec({cx - 0.35f * u, sy + 0.8f * u, 0.7f * u, 0.7f * u}, sym);
      }
      break;
    }
    case ItemShovel:  // diagonal wooden handle, grey blade at the bottom left
      DrawLineEx({cx + 3.6f * u, cy - 3.6f * u}, {cx - 1.0f * u, cy + 1.0f * u}, 1.0f * u, Color{150, 100, 56, 255});
      DrawLineEx({cx + 2.6f * u, cy - 4.0f * u}, {cx + 4.0f * u, cy - 2.6f * u}, 1.0f * u, Color{120, 80, 46, 255});
      DrawTriangle({cx - 0.2f * u, cy + 0.2f * u}, {cx - 4.0f * u, cy + 1.6f * u}, {cx - 1.6f * u, cy + 4.0f * u}, Color{170, 175, 185, 255});
      DrawTriangle({cx - 0.2f * u, cy + 0.2f * u}, {cx - 1.6f * u, cy + 4.0f * u}, {cx - 4.0f * u, cy + 1.6f * u}, Color{170, 175, 185, 255});
      DrawLineEx({cx - 0.2f * u, cy + 0.2f * u}, {cx - 4.0f * u, cy + 1.6f * u}, 1.0f, outline);
      DrawLineEx({cx - 0.2f * u, cy + 0.2f * u}, {cx - 1.6f * u, cy + 4.0f * u}, 1.0f, outline);
      break;
    case ItemBow:  // wooden arc with a string and an arrow
      DrawRingLines({cx - 2.0f * u, cy}, 4.0f * u, 4.6f * u, -60, 60, 16, Color{150, 100, 50, 255});
      DrawRing({cx - 2.0f * u, cy}, 4.0f * u, 4.7f * u, -60, 60, 16, Color{150, 100, 50, 255});
      DrawLineEx({cx, cy - 3.9f * u}, {cx, cy + 3.9f * u}, 1.0f, Color{230, 230, 230, 255});
      DrawLineEx({cx - 3.0f * u, cy}, {cx + 4.0f * u, cy}, 0.6f * u, Color{200, 170, 120, 255});
      DrawTriangle({cx + 4.2f * u, cy}, {cx + 3.0f * u, cy - 0.9f * u}, {cx + 3.0f * u, cy + 0.9f * u}, Color{170, 175, 185, 255});
      break;
    // ---- physics items: flat 2D versions of the reference sheet (side view, barrel to the right) ----
    case ItemGustCannon: {
      const Rectangle body{cx - 3.6f * u, cy - 1.8f * u, 4.6f * u, 3.0f * u};
      DrawRectangleRounded(body, 0.3f, 6, Color{228, 232, 240, 255});
      DrawRectangleRec({cx - 3.2f * u, cy - 1.8f * u, 3.8f * u, 0.9f * u}, Color{40, 120, 230, 255});
      DrawRectangleRec({cx + 1.0f * u, cy - 1.4f * u, 2.4f * u, 2.2f * u}, Color{60, 64, 76, 255});
      DrawRectangleRec({cx + 3.3f * u, cy - 1.8f * u, 0.8f * u, 3.0f * u}, Color{90, 235, 255, 255});
      DrawRectangleRec({cx - 2.6f * u, cy + 1.2f * u, 1.3f * u, 2.6f * u}, Color{60, 64, 76, 255});
      DrawRectangleRoundedLines(body, 0.3f, 6, outline);
      for (int i = 0; i < 3; ++i)  // wind swirl
        DrawRingLines({cx + 4.6f * u, cy - 0.3f * u}, (1.0f + i * 0.8f) * u, (1.2f + i * 0.8f) * u, -60, 60, 8, Color{150, 230, 255, 200});
      break;
    }
    case ItemBubbleCannon:
      DrawRectangleRounded({cx - 4.0f * u, cy - 0.6f * u, 4.4f * u, 2.6f * u}, 0.3f, 6, Color{196, 200, 214, 255});
      DrawRectangleRec({cx + 0.2f * u, cy - 1.0f * u, 1.4f * u, 3.4f * u}, Color{150, 80, 220, 255});
      DrawRectangleRec({cx - 3.4f * u, cy + 1.8f * u, 1.2f * u, 2.0f * u}, Color{70, 64, 90, 255});
      DrawCircle((int)(cx + 2.6f * u), (int)(cy - 1.8f * u), 2.2f * u, Color{220, 200, 255, 150});
      DrawCircleLines((int)(cx + 2.6f * u), (int)(cy - 1.8f * u), 2.2f * u, Color{250, 240, 255, 255});
      DrawCircle((int)(cx + 1.9f * u), (int)(cy - 2.6f * u), 0.5f * u, WHITE);
      break;
    case ItemGravityGun:
      DrawRectangleRounded({cx - 4.0f * u, cy - 1.2f * u, 4.6f * u, 2.6f * u}, 0.25f, 6, Color{250, 192, 40, 255});
      for (int i = 0; i < 3; ++i) DrawRectangleRec({cx - 3.4f * u + i * 1.4f * u, cy - 1.2f * u, 0.5f * u, 2.6f * u}, Color{34, 34, 38, 255});
      DrawRectangleRec({cx - 3.2f * u, cy + 1.4f * u, 1.2f * u, 2.2f * u}, Color{34, 34, 38, 255});
      DrawLineEx({cx + 0.6f * u, cy - 0.6f * u}, {cx + 2.2f * u, cy - 2.2f * u}, 0.7f * u, Color{34, 34, 38, 255});
      DrawLineEx({cx + 0.6f * u, cy + 0.8f * u}, {cx + 2.2f * u, cy + 2.4f * u}, 0.7f * u, Color{34, 34, 38, 255});
      DrawRectangleRec({cx + 2.0f * u, cy - 1.4f * u, 2.4f * u, 2.4f * u}, Color{140, 140, 148, 255});
      DrawRectangleLinesEx({cx + 2.0f * u, cy - 1.4f * u, 2.4f * u, 2.4f * u}, 1.0f, outline);
      DrawCircleLines((int)(cx + 3.2f * u), (int)(cy - 0.2f * u), 2.2f * u, Color{80, 190, 255, 255});
      break;
    case ItemPogo:
      DrawRectangleRec({cx - 3.0f * u, cy - 4.2f * u, 6.0f * u, 0.9f * u}, Color{232, 64, 48, 255});
      DrawRectangleRec({cx - 3.4f * u, cy - 4.3f * u, 1.0f * u, 1.1f * u}, Color{255, 150, 40, 255});
      DrawRectangleRec({cx + 2.4f * u, cy - 4.3f * u, 1.0f * u, 1.1f * u}, Color{255, 150, 40, 255});
      DrawRectangleRec({cx - 0.5f * u, cy - 3.4f * u, 1.0f * u, 4.6f * u}, Color{250, 192, 40, 255});
      DrawRectangleRec({cx - 2.0f * u, cy + 0.6f * u, 4.0f * u, 0.7f * u}, Color{250, 192, 40, 255});
      for (int i = 0; i < 4; ++i) DrawLineEx({cx - 1.0f * u, cy + (1.7f + i * 0.6f) * u}, {cx + 1.0f * u, cy + (2.0f + i * 0.6f) * u}, 0.4f * u, Color{170, 175, 185, 255});
      break;
    case ItemTowerCharge:
      DrawRectangleRounded({cx - 3.8f * u, cy - 3.0f * u, 7.6f * u, 6.6f * u}, 0.15f, 6, Color{214, 44, 38, 255});
      DrawRectangleRec({cx - 3.8f * u, cy - 0.4f * u, 7.6f * u, 1.0f * u}, Color{30, 30, 34, 255});
      DrawRectangleRec({cx + 1.4f * u, cy - 3.0f * u, 1.0f * u, 6.6f * u}, Color{30, 30, 34, 255});
      DrawRectangleRec({cx - 2.8f * u, cy - 2.4f * u, 3.6f * u, 1.6f * u}, Color{30, 30, 34, 255});
      DrawRectangleRec({cx - 2.4f * u, cy - 2.0f * u, 2.8f * u, 0.8f * u}, Color{255, 60, 40, 255});
      DrawCircle((int)(cx + 2.4f * u), (int)(cy - 3.6f * u), 0.9f * u, Color{255, 220, 60, 255});
      break;
    case ItemSlimeBall:
      DrawCircle((int)cx, (int)(cy + 0.5f * u), 3.4f * u, Color{110, 220, 40, 255});
      DrawCircle((int)(cx - 1.0f * u), (int)(cy - 0.6f * u), 1.2f * u, Color{190, 255, 120, 255});
      DrawCircle((int)(cx + 3.4f * u), (int)(cy - 2.6f * u), 0.8f * u, Color{120, 230, 50, 255});
      DrawCircle((int)(cx - 3.6f * u), (int)(cy + 3.0f * u), 0.7f * u, Color{120, 230, 50, 255});
      break;
    case ItemAirbag:
      DrawRectangleRounded({cx - 4.2f * u, cy - 1.0f * u, 8.4f * u, 4.2f * u}, 0.45f, 8, Color{250, 196, 40, 255});
      DrawRectangleRounded({cx - 3.2f * u, cy - 1.8f * u, 6.4f * u, 2.6f * u}, 0.45f, 8, WHITE);
      DrawTriangle({cx, cy - 1.6f * u}, {cx - 1.4f * u, cy - 0.2f * u}, {cx + 1.4f * u, cy - 0.2f * u}, Color{50, 130, 240, 255});
      DrawRectangleRec({cx - 0.4f * u, cy - 0.3f * u, 0.8f * u, 0.9f * u}, Color{50, 130, 240, 255});
      break;
    case ItemGravityOrb:
      DrawCircle((int)cx, (int)cy, 3.2f * u, Color{70, 24, 130, 255});
      DrawRing({cx, cy}, 1.0f * u, 2.0f * u, 30, 300, 14, Color{190, 110, 255, 255});
      DrawEllipseLines((int)cx, (int)cy, 4.4f * u, 1.4f * u, Color{210, 140, 255, 255});
      DrawRectangleRec({cx + 3.6f * u, cy - 3.2f * u, 0.9f * u, 0.9f * u}, Color{60, 30, 90, 255});
      DrawRectangleRec({cx - 4.2f * u, cy + 2.6f * u, 0.8f * u, 0.8f * u}, Color{60, 30, 90, 255});
      break;
    case ItemReinforced:
    case ItemAnchor: {
      DrawRectangleRec({cx - 3.6f * u, cy - 3.6f * u, 7.2f * u, 7.2f * u}, Color{140, 140, 150, 255});
      DrawRectangleLinesEx({cx - 3.6f * u, cy - 3.6f * u, 7.2f * u, 7.2f * u}, 1.2f, outline);
      if (item == ItemReinforced) {
        const Color g{242, 182, 40, 255};
        DrawRectangleRec({cx - 3.6f * u, cy - 3.6f * u, 2.0f * u, 2.0f * u}, g);
        DrawRectangleRec({cx + 1.6f * u, cy - 3.6f * u, 2.0f * u, 2.0f * u}, g);
        DrawRectangleRec({cx - 3.6f * u, cy + 1.6f * u, 2.0f * u, 2.0f * u}, g);
        DrawRectangleRec({cx + 1.6f * u, cy + 1.6f * u, 2.0f * u, 2.0f * u}, g);
      } else {
        const Color cyn{60, 225, 245, 255};
        DrawRectangleRec({cx - 0.4f * u, cy - 2.4f * u, 0.8f * u, 4.4f * u}, cyn);
        DrawRectangleRec({cx - 1.4f * u, cy - 1.6f * u, 2.8f * u, 0.6f * u}, cyn);
        DrawRingLines({cx, cy - 2.6f * u}, 0.5f * u, 0.9f * u, 0, 360, 10, cyn);
        DrawRing({cx, cy + 0.6f * u}, 1.8f * u, 2.4f * u, 100, 260, 12, cyn);
      }
      break;
    }
    default:
      break;
  }
}

namespace {
// Training guide: progress strip, off-screen pointer, the big animated prompt and the "done" check.
void DrawTrainingGuide(const HudData& h, float s, float hotX, float hotY, float slot, float slotGap) {
  const float W = (float)h.screenW, H = (float)h.screenH, cx = W * 0.5f, cy = H * 0.5f;
  const float now = (float)GetTime(), pulse = 0.5f + 0.5f * sinf(now * 6.0f), margin = 16.0f * s;

  // progress strip: one picture per objective
  const float st = 40.0f * s, sg = 8.0f * s, sw = st * (float)h.tutSteps + sg * (float)(h.tutSteps - 1);
  Panel({cx - sw * 0.5f - 12.0f * s, margin, sw + 24.0f * s, st + 16.0f * s}, 0.72f);
  for (int i = 0; i < h.tutSteps; ++i) {
    const float x = cx - sw * 0.5f + (st + sg) * (float)i + st * 0.5f, y = margin + 8.0f * s + st * 0.5f;
    const bool done = i < h.tutStep, cur = i == h.tutStep;
    if (cur) DrawCircleV({x, y}, st * (0.56f + 0.05f * pulse), kGold);
    DrawCircleV({x, y}, st * 0.48f, done ? Color{38, 150, 84, 255} : (cur ? Color{74, 66, 120, 255} : Color{40, 44, 74, 255}));
    if (done) DrawGlyph(GlyphCheck, x, y, st * 0.6f, WHITE);
    else DrawIconCode(h.tutIcons[i], x, y, st * (cur ? 0.68f : 0.55f), WHITE, cur ? 1.0f : 0.45f);
  }

  if (h.tutDone > 0.0f) {  // done: a big check pops in the middle
    const float a = Clamp01(h.tutDone * 1.8f), grow = 1.0f + 0.35f * Clamp01((h.tutDone - 0.75f) * 4.0f);
    DrawCircleV({cx, cy - 10.0f * s}, 64.0f * s * grow, Fade(Color{14, 10, 30, 255}, 0.6f * a));
    DrawCircleV({cx, cy - 10.0f * s}, 56.0f * s * grow, Fade(Color{44, 190, 100, 255}, a));
    DrawGlyph(GlyphCheck, cx, cy - 10.0f * s, 74.0f * s * grow, Fade(WHITE, a));
    return;
  }
  if (h.tutPrompt == TutNone) return;

  // the marker is off screen: a big arrow near the rim points to it (on screen it is a 3D beacon)
  if (h.tutMark && !h.tutMarkOn) {
    const float r = std::fmin(W, H) * 0.24f + 10.0f * s * pulse;
    DrawArrow(cx + cosf(h.tutMarkAngle) * r * 1.25f, cy - 30.0f * s + sinf(h.tutMarkAngle) * r, h.tutMarkAngle,
              (64.0f + 22.0f * h.tutUrge) * s, kGold);
  }

  // the prompt: the exact key / button, big and moving
  const float k = s * (1.0f + 0.22f * h.tutUrge + 0.06f * h.tutUrge * pulse);
  const float wide = (h.tutPrompt == TutTower ? 340.0f : (h.tutPrompt == TutWalkTo ? (h.tutItem ? 270.0f : 210.0f) : 196.0f)) * k;
  const float high = 140.0f * k;
  Rectangle c = {cx - wide * 0.5f, hotY - 36.0f * s - high, wide, high};
  const float iy = c.y + (h.tutWord ? 54.0f : 70.0f) * k;
  const float press = std::fmod(now, 0.9f) < 0.45f ? 1.0f : 0.0f;
  DrawRectangleRounded({c.x - 3.0f * s, c.y - 3.0f * s, c.width + 6.0f * s, c.height + 6.0f * s}, 0.24f, 10,
                       Fade(kGold, 0.55f + 0.45f * pulse));
  DrawRectangleRounded(c, 0.22f, 10, Fade(Color{28, 26, 58, 255}, 0.94f));
  switch (h.tutPrompt) {
    case TutLookAt: {  // the mouse slides the way the view has to turn
      const float t = std::fmod(now, 1.1f) / 1.1f, e = t < 0.75f ? t / 0.75f : 1.0f;
      if (fabsf(h.tutAimY) > fabsf(h.tutAimX)) {  // up / down: the arrow goes beside the mouse
        const float up = h.tutAimY < 0 ? -1.0f : 1.0f;
        DrawMouse(cx - 28.0f * k, iy + up * (e - 0.5f) * 26.0f * k, 62.0f * k, MouseNone, 0);
        DrawArrow(cx + 34.0f * k, iy + up * (e - 0.5f) * 14.0f * k, up * 1.5708f, 54.0f * k, kGold);
        break;
      }
      DrawMouse(cx + h.tutAimX * (e - 0.6f) * 60.0f * k, iy + h.tutAimY * (e - 0.5f) * 24.0f * k, 66.0f * k, MouseNone, 0);
      if (fabsf(h.tutAimX) + fabsf(h.tutAimY) > 0.05f) {
        const float ang = atan2f(h.tutAimY, h.tutAimX);
        DrawArrow(cx + cosf(ang) * 68.0f * k, iy + sinf(ang) * 34.0f * k, ang, 34.0f * k, kGold);
      }
      break;
    }
    case TutWalkTo:
      DrawWasd(cx - (h.tutItem ? 46.0f * k : 0.0f), iy, 38.0f * k, h.tutKeys, press);
      if (h.tutItem) DrawItemIcon(h.tutItem, cx + 72.0f * k, iy, 62.0f * k);
      break;
    case TutJump:
      DrawKey(cx, iy + 20.0f * k, 42.0f * k, "SPACE", press, true);
      DrawArrow(cx, iy - 24.0f * k - 8.0f * k * press, -1.5708f, 36.0f * k, kGold);
      break;
    case TutSelect: {
      char kb[4];
      snprintf(kb, sizeof(kb), "%d", h.tutSlot + 1);
      DrawKey(cx - 38.0f * k, iy, 52.0f * k, kb, press, true);
      DrawItemIcon(h.tutItem, cx + 38.0f * k, iy, 62.0f * k);
      break;
    }
    case TutClick:
    case TutHoldClick:
      DrawMouse(cx - (h.tutItem ? 38.0f * k : 0.0f), iy, 72.0f * k, MouseLeft, h.tutPrompt == TutHoldClick ? 1.0f : press);
      if (h.tutItem) DrawItemIcon(h.tutItem, cx + 38.0f * k, iy, 60.0f * k);
      if (h.tutPrompt == TutHoldClick)  // "keep it pressed": a ring filling round and round
        DrawProgressRing(cx + 38.0f * k, iy, 44.0f * k, 6.0f * k, std::fmod(now, 1.2f) / 1.2f, kGold);
      break;
    case TutTower: {  // hold SPACE + hold the right button; the little figure climbs on its own blocks
      DrawKey(c.x + 64.0f * k, iy, 38.0f * k, "SPACE", 1, true);
      DrawGlyph(GlyphPlus, c.x + 130.0f * k, iy, 22.0f * k, WHITE);
      DrawMouse(c.x + 176.0f * k, iy, 72.0f * k, MouseRight, 1);
      const float t = std::fmod(now * 1.6f, 3.0f), bx = c.x + 270.0f * k, b0 = iy + 46.0f * k, bs = 19.0f * k;
      const int n = (int)t;
      for (int i = 0; i <= n; ++i) {
        const Rectangle b = {bx - bs * 0.5f, b0 - bs * (float)(i + 1), bs - 1.0f, bs - 1.0f};
        DrawRectangleRounded(b, 0.15f, 4, Color{214, 160, 92, 255});
        DrawRectangleRoundedLinesEx(b, 0.15f, 4, 1.5f * s, Color{110, 72, 36, 255});
      }
      const float hop = sinf((t - (float)n) * 3.1416f) * bs * 0.5f;
      DrawGlyph(GlyphPerson, bx, b0 - bs * (float)(n + 1) - 12.0f * k - hop, 27.0f * k, Color{140, 220, 255, 255});
      DrawArrow(bx + 34.0f * k, iy, -1.5708f, 40.0f * k, kHpGreen);
      break;
    }
    default: break;
  }
  if (h.tutWord) TextCentered(h.tutWord, cx, c.y + c.height - 33.0f * k, (int)(23.0f * k), WHITE, s);
  if (h.tutNeed > 0) {  // pips: how many are done
    for (int i = 0; i < h.tutNeed; ++i) {
      const float x = cx + ((float)i - (float)(h.tutNeed - 1) * 0.5f) * 24.0f * s, y = c.y - 18.0f * s;
      DrawCircleV({x, y}, 9.5f * s, Fade(kPanelBg, 0.9f));
      DrawCircleV({x, y}, 7.0f * s, i < h.tutCount ? kHpGreen : Fade(WHITE, 0.35f));
    }
  } else if (h.tutProgress >= 0.0f) {
    Bar({c.x + 16.0f * s, c.y - 20.0f * s, c.width - 32.0f * s, 11.0f * s}, h.tutProgress, kHpGreen);
  }
  if (h.tutSlot >= 0 && h.tutSlot != h.selected) {  // arrow dropping onto the slot
    const float x = hotX + (float)h.tutSlot * (slot + slotGap) + slot * 0.5f;
    DrawArrow(x, hotY - 34.0f * s - 12.0f * s * pulse, 1.5708f, (36.0f + 14.0f * h.tutUrge) * s, kGold);
  }
}

}  // namespace

void DrawHud(const HudData& h) {
  const float s = ScaleFor(h.screenW, h.screenH);
  const int W = h.screenW;
  const int H = h.screenH;
  const float margin = 16.0f * s;
  const Color accent = SlotColor(h.mySlot);
  const float cx = (float)W * 0.5f;
  const float cy = (float)H * 0.5f;

  // (7) Damage feedback: red edge vignette + directional arrow.
  if (h.damageFlash > 0.0f) {
    float a = Clamp01(0.45f * h.damageFlash);
    float edge = 120.0f * s;
    if (edge > (float)W * 0.5f) edge = (float)W * 0.5f;
    if (edge > (float)H * 0.5f) edge = (float)H * 0.5f;
    Color r0 = Fade(kDamageRed, a);
    Color r1 = Fade(kDamageRed, 0.0f);
    DrawRectangleGradientV(0, 0, W, (int)edge, r0, r1);
    DrawRectangleGradientV(0, H - (int)edge, W, (int)edge, r1, r0);
    DrawRectangleGradientH(0, 0, (int)edge, H, r0, r1);
    DrawRectangleGradientH(W - (int)edge, 0, (int)edge, H, r1, r0);
  }
  if (h.healFlash > 0.0f) {
    float a = Clamp01(0.40f * h.healFlash);
    float edge = 110.0f * s;
    if (edge > (float)W * 0.5f) edge = (float)W * 0.5f;
    if (edge > (float)H * 0.5f) edge = (float)H * 0.5f;
    Color g0 = Fade(Color{60, 220, 100, 255}, a);
    Color g1 = Fade(Color{60, 220, 100, 255}, 0.0f);
    DrawRectangleGradientV(0, 0, W, (int)edge, g0, g1);
    DrawRectangleGradientV(0, H - (int)edge, W, (int)edge, g1, g0);
    DrawRectangleGradientH(0, 0, (int)edge, H, g0, g1);
    DrawRectangleGradientH(W - (int)edge, 0, (int)edge, H, g1, g0);
  }
  if (h.damageDirT > 0.0f) {
    float ang = h.damageDirAngle;
    float radius = 110.0f * s;
    // angle 0 = up, +pi/2 = right, so screen direction is (sin, -cos).
    Vector2 dir = {sinf(ang), -cosf(ang)};
    Vector2 perp = {cosf(ang), sinf(ang)};
    Vector2 tip = {cx + dir.x * (radius + 12.0f * s), cy + dir.y * (radius + 12.0f * s)};
    Vector2 b1 = {cx + dir.x * (radius - 4.0f * s) + perp.x * 8.0f * s,
                  cy + dir.y * (radius - 4.0f * s) + perp.y * 8.0f * s};
    Vector2 b2 = {cx + dir.x * (radius - 4.0f * s) - perp.x * 8.0f * s,
                  cy + dir.y * (radius - 4.0f * s) - perp.y * 8.0f * s};
    DrawTriangle(b1, b2, tip, Fade(kDamageRed, Clamp01(h.damageDirT)));
  }

  // (4e) Inside the toxic gas: green screen (under every panel)
  if (h.inGas) {
    DrawRectangle(0, 0, W, H, Fade(Color{70, 170, 40, 255}, 0.28f));
    float edge = 140.0f * s;
    Color g0 = Fade(Color{40, 120, 20, 255}, 0.55f), g1 = Fade(Color{40, 120, 20, 255}, 0.0f);
    DrawRectangleGradientV(0, 0, W, (int)edge, g0, g1);
    DrawRectangleGradientV(0, H - (int)edge, W, (int)edge, g1, g0);
    DrawRectangleGradientH(0, 0, (int)edge, H, g0, g1);
    DrawRectangleGradientH(W - (int)edge, 0, (int)edge, H, g1, g0);
    if (!h.spectating) {  // get out: a bouncing arrow up, the gas below it
      const float b = std::fabs(sinf((float)GetTime() * 5.0f)) * 16.0f * s;
      DrawArrow(cx, cy - 130.0f * s - b, -1.5708f, 74.0f * s, Color{190, 255, 110, 255});
      DrawGlyph(GlyphGas, cx, cy - 66.0f * s, 44.0f * s, Color{190, 255, 140, 255});
    }
  }

  // (1) Crosshair (only while alive and playing).
  if (h.alive && !h.spectating) {
    float gap = 5.0f * s;
    float len = 9.0f * s;
    float th = 2.0f * s;
    Color dark = Fade(BLACK, 0.6f);
    DrawLineEx({cx, cy - gap - len}, {cx, cy - gap}, th + 2.0f * s, dark);
    DrawLineEx({cx, cy + gap}, {cx, cy + gap + len}, th + 2.0f * s, dark);
    DrawLineEx({cx - gap - len, cy}, {cx - gap, cy}, th + 2.0f * s, dark);
    DrawLineEx({cx + gap, cy}, {cx + gap + len, cy}, th + 2.0f * s, dark);
    DrawLineEx({cx, cy - gap - len}, {cx, cy - gap}, th, WHITE);
    DrawLineEx({cx, cy + gap}, {cx, cy + gap + len}, th, WHITE);
    DrawLineEx({cx - gap - len, cy}, {cx - gap, cy}, th, WHITE);
    DrawLineEx({cx + gap, cy}, {cx + gap + len, cy}, th, WHITE);
    DrawCircle((int)cx, (int)cy, 1.6f * s, WHITE);

    // Hit marker: an X around the center (red + bigger on a kill).
    if (h.hitMarker > 0.0f) {
      Color hm = h.hitMarkerKill ? Color{255, 70, 70, 255} : WHITE;
      hm = Fade(hm, Clamp01(h.hitMarker));
      float inner = (h.hitMarkerKill ? 8.0f : 6.0f) * s;
      float outer = (h.hitMarkerKill ? 20.0f : 15.0f) * s;
      for (int sx = -1; sx <= 1; sx += 2) {
        for (int sy = -1; sy <= 1; sy += 2) {
          Vector2 a = {cx + (float)sx * inner, cy + (float)sy * inner};
          Vector2 b = {cx + (float)sx * outer, cy + (float)sy * outer};
          DrawLineEx(a, b, 2.0f * s, hm);
        }
      }
    }

    // Build target preview: small square under the crosshair.
    if (h.buildTargetShown) {
      float sq = 14.0f * s;
      Rectangle br = {cx - sq * 0.5f, cy + 22.0f * s, sq, sq};
      Color bc = h.buildTargetValid ? Color{70, 220, 90, 255} : Color{230, 70, 70, 255};
      DrawRectangleRec(br, Fade(bc, 0.25f));
      DrawRectangleLinesEx(br, 2.0f * s, bc);
    }
  }

  const float now = (float)GetTime();
  const float pulse = 0.5f + 0.5f * sinf(now * 6.0f);

  // (2) Health (bottom left): heart and bar; the heart beats when it is low.
  const float hpH = 44.0f * s;
  if (!h.spectating) {
    const float frac = h.maxHp > 0 ? (float)h.hp / (float)h.maxHp : 0.0f;
    const Color hc = frac > 0.6f ? kHpGreen : (frac > 0.3f ? kHpYellow : kHpRed);
    const bool low = frac <= 0.3f;
    const float beat = low ? 1.0f + 0.18f * pulse : 1.0f + 0.35f * h.hpNudge + 0.25f * h.healFlash;
    const float y = (float)H - margin - hpH * 0.5f;
    Rectangle bar = {margin + 30.0f * s, y - 13.0f * s, 196.0f * s, 26.0f * s};
    DrawRectangleRounded({bar.x - 3.0f * s, bar.y - 3.0f * s, bar.width + 6.0f * s, bar.height + 6.0f * s}, 0.5f, 8, Fade(kPanelBg, 0.8f));
    Bar(bar, frac, hc);
    char buf[16];
    snprintf(buf, sizeof(buf), "%d", h.hp);
    const int fs = (int)(18.0f * s);
    TextShadow(buf, bar.x + bar.width - 10.0f * s - (float)MeasureText(buf, fs), bar.y + (bar.height - (float)fs) * 0.5f, fs, WHITE, s);
    DrawGlyph(GlyphHeart, margin + 22.0f * s, y, 50.0f * s * beat, Color{14, 10, 30, 235});
    DrawGlyph(GlyphHeart, margin + 22.0f * s, y, 40.0f * s * beat, kHpRed);
  }

  // (3) Hotbar (bottom center). Spectators see the flying controls as keys instead.
  const float slot = 54.0f * s, slotGap = 5.0f * s;
  const float hotW = slot * (float)kInvSlots + slotGap * (float)(kInvSlots - 1);
  const float hotX = cx - hotW * 0.5f, hotY = (float)H - margin - slot - 6.0f * s;
  if (h.spectating) {
    Rectangle p = {cx - 190.0f * s, (float)H - margin - 70.0f * s, 380.0f * s, 70.0f * s};
    Panel(p, 0.7f);
    const float y = p.y + p.height * 0.5f;
    DrawGlyph(GlyphEye, p.x + 42.0f * s, y, 44.0f * s, WHITE);
    DrawWasd(p.x + 120.0f * s, y, 24.0f * s, 0, 0);
    DrawKey(p.x + 208.0f * s, y, 26.0f * s, "SPACE", 0, false);
    DrawArrow(p.x + 256.0f * s, y, -1.5708f, 24.0f * s, kGold);
    DrawKey(p.x + 310.0f * s, y, 26.0f * s, "SHIFT", 0, false);
    DrawArrow(p.x + 358.0f * s, y, 1.5708f, 24.0f * s, kGold);
  } else {
    Panel({hotX - 8.0f * s, hotY - 8.0f * s, hotW + 16.0f * s, slot + 16.0f * s}, 0.5f);
    for (int i = 0; i < kInvSlots; ++i) {
      const bool sel = (i == h.selected), want = (i == h.tutSlot && !sel);
      const float raise = sel ? 6.0f * s : (want ? 8.0f * s * pulse : 0.0f);
      Rectangle r = {hotX + (float)i * (slot + slotGap), hotY - raise, slot, slot};
      if (sel) DrawRectangleRounded({r.x - 4.0f * s, r.y - 4.0f * s, r.width + 8.0f * s, r.height + 8.0f * s}, 0.25f, 8,
                                    Fade(accent, 0.35f));
      if (want) {
        const float g = (5.0f + 5.0f * pulse) * s;
        DrawRectangleRounded({r.x - g, r.y - g, r.width + 2 * g, r.height + 2 * g}, 0.28f, 8, Fade(kGold, 0.35f + 0.4f * pulse));
      }
      DrawRectangleRounded(r, 0.2f, 8, sel ? Color{58, 62, 96, 235} : Color{30, 33, 58, 210});
      DrawRectangleRounded({r.x + 2.0f * s, r.y + 2.0f * s, r.width - 4.0f * s, r.height * 0.45f}, 0.3f, 8,
                           Fade(WHITE, sel ? 0.10f : 0.05f));
      const InvSlot& it = h.inv[i];
      if (h.slotPop[i] > 0.0f)  // just grew: bright flash behind the icon
        DrawRectangleRounded(r, 0.2f, 8, Fade(Color{255, 230, 120, 255}, 0.45f * h.slotPop[i]));
      if (it.count > 0 && it.item != ItemNone) {
        DrawItemIcon(it.item, r.x + r.width * 0.5f, r.y + r.height * 0.52f, slot * 0.84f * (1.0f + 0.3f * h.slotPop[i]));
        if (it.count > 1) {
          char cb[8];
          snprintf(cb, sizeof(cb), "%d", it.count);
          int fsz = (int)(16.0f * s);
          int cw = MeasureText(cb, fsz);
          TextOutlined(cb, r.x + r.width - (float)cw - 5.0f * s, r.y + r.height - (float)fsz - 3.0f * s, fsz, WHITE, s * 0.6f);
        }
      }
      char kb[4];
      snprintf(kb, sizeof(kb), "%d", i + 1);
      TextShadow(kb, r.x + 5.0f * s, r.y + 3.0f * s, (int)(12.0f * s), Fade(WHITE, sel || want ? 0.95f : 0.5f), s);
      DrawRectangleRoundedLinesEx(r, 0.2f, 8, sel || want ? 3.0f * s : 1.0f * s, want ? kGold : (sel ? accent : Fade(WHITE, 0.16f)));
      if (sel && h.useReady < 1.0f)  // cooldown: a shade that drains away
        DrawRectangleRounded({r.x, r.y, r.width, r.height * (1.0f - Clamp01(h.useReady))}, 0.2f, 8, Fade(BLACK, 0.45f));
    }
    // pickups: "+3 [picture]" floating up at the right end of the hotbar
    int row = 0;
    for (int k = 0; k < 4; ++k) {
      if (h.toastAge[k] < 0 || h.toastAge[k] > 2.2f || h.toastItem[k] <= 0) continue;
      const float a = h.toastAge[k];
      const float alpha = a < 0.15f ? a / 0.15f : (a > 1.7f ? 1.0f - (a - 1.7f) / 0.5f : 1.0f);
      const float ty = hotY - 30.0f * s - (float)row * 40.0f * s - a * 10.0f * s;
      const float tx = hotX + hotW - 24.0f * s;
      char tb[16];
      snprintf(tb, sizeof(tb), "+%d", h.toastCount[k]);
      const int fs = (int)(22.0f * s);
      if (alpha > 0.5f) DrawItemIcon(h.toastItem[k], tx, ty, 34.0f * s);
      TextOutlined(tb, tx - 24.0f * s - (float)MeasureText(tb, fs), ty - (float)fs * 0.5f, fs, Fade(kGold, alpha), s * 0.6f);
      ++row;
    }
    // just switched: which mouse button uses this item, and its name
    if (h.selectedNameT > 0.0f && h.selected >= 0 && h.selected < kInvSlots && !h.tut) {
      const InvSlot& it = h.inv[h.selected];
      const int item = it.count > 0 ? it.item : (int)ItemNone;
      const char* nm = GetItemInfo(item).name;
      const bool passive = item == ItemPogo || item == ItemAirbag;
      const float a = Clamp01(h.selectedNameT);
      const int fs = (int)(17.0f * s);
      const int w = MeasureText(nm, fs);
      const float pw = (float)w + (passive ? 28.0f : 56.0f) * s;
      Rectangle np = {cx - pw * 0.5f, hotY - 50.0f * s, pw, 34.0f * s};
      DrawRectangleRounded(np, 0.5f, 8, Fade(kPanelBg, 0.7f * a));
      float x = np.x + 14.0f * s;
      if (!passive) {
        DrawMouse(x + 9.0f * s, np.y + 17.0f * s, 27.0f * s, PlacedCell(item) ? MouseRight : MouseLeft, pulse * 0.35f, a);
        x += 28.0f * s;
      }
      TextShadow(nm, x, np.y + (np.height - (float)fs) * 0.5f, fs, Fade(WHITE, a), s);
    }
  }

  // (4) Active buffs (above the health bar): the potion inside a ring that runs out
  if (!h.spectating) {
    float bx = margin + 24.0f * s;
    const float by = (float)H - margin - hpH - 34.0f * s;
    for (int b = 0; b < BuffCount; ++b) {
      const float left = h.buffLeft[b];
      if (left <= 0.0f) continue;
      const bool off = left < 3.0f && std::fmod(left, 0.4f) < 0.2f;
      DrawCircleV({bx, by}, 22.0f * s, Fade(kPanelBg, 0.8f));
      DrawProgressRing(bx, by, 23.0f * s, 4.5f * s, left / kBuffTime, ItemCol(ItemSpeedPotion + b), off ? 0.3f : 1.0f);
      DrawItemIcon(ItemSpeedPotion + b, bx, by, 32.0f * s);
      bx += 54.0f * s;
    }
  }

  // (4b) Round bar (top center): players left | clock | next gift. Hidden in the training (no rounds there).
  float roundBottom = margin;
  if (!h.tut) {
    const bool live = h.roundState == HudLive, warm = h.roundState == HudWarmup, over = h.roundState == HudOver;
    Rectangle p = {cx - 138.0f * s, margin, 276.0f * s, 52.0f * s};
    DrawRectangleRounded({p.x - 2.0f * s, p.y - 2.0f * s, p.width + 4.0f * s, p.height + 4.0f * s}, 0.5f, 10, Fade(WHITE, 0.14f));
    DrawRectangleRounded(p, 0.5f, 10, Fade(kPanelBg, 0.82f));
    const float y = p.y + p.height * 0.5f;
    char buf[24];
    const int bsz = (int)(30.0f * s), msz = (int)(22.0f * s);
    // left: people still in (or in the room)
    snprintf(buf, sizeof(buf), "%d", live ? h.alivePlayers : h.players);
    DrawGlyph(GlyphPerson, p.x + 30.0f * s, y, 27.0f * s, live ? Color{140, 220, 255, 255} : kMuted);
    TextShadow(buf, p.x + 47.0f * s, y - (float)msz * 0.5f, msz, WHITE, s);
    // middle: the clock (live), waiting people (warm-up), next round ring (over)
    if (live) {
      FormatClock(buf, sizeof(buf), h.roundTimeLeft);
      const bool hurry = h.roundTimeLeft < 30.0f;
      TextCentered(buf, cx, y - (float)bsz * 0.5f, bsz, hurry && std::fmod(h.roundTimeLeft, 1.0f) < 0.5f ? kHpRed : WHITE, s);
    } else if (warm && h.waiting) {
      DrawGlyph(GlyphPerson, cx - 17.0f * s, y, 32.0f * s, kHpGreen);
      DrawGlyph(GlyphPersonEmpty, cx + 17.0f * s, y, 32.0f * s, Fade(WHITE, 0.35f + 0.65f * pulse));
    } else if (over) {
      DrawProgressRing(cx, y, 21.0f * s, 4.0f * s, h.roundTimeLeft / kRoundOverTime, kGold);
      DrawGlyph(GlyphRestart, cx, y, 23.0f * s, kGold);
    } else {
      DrawGlyph(GlyphClock, cx, y, 34.0f * s, kGold);
    }
    // right: the next gift everyone gets
    const float gx = p.x + p.width - 34.0f * s;
    if (live || warm) {
      const bool soon = h.nextItemIn < 5.0f;
      const float bump = soon ? 1.0f + 0.16f * pulse : 1.0f;
      DrawProgressRing(gx, y, 21.0f * s * bump, 4.0f * s, 1.0f - h.nextItemIn / kItemIntervalHud, kGold);
      DrawGlyph(GlyphGift, gx, y, 25.0f * s * bump, soon ? Color{255, 240, 150, 255} : kGold);
    } else {
      DrawGlyph(GlyphGift, gx, y, 25.0f * s, Fade(kGold, 0.35f));
    }
    roundBottom = p.y + p.height;
    // before the gas: "dig for blocks" until the warning, then "go up"
    if (!h.gasActive && h.gasWarn >= 0.0f && live) {
      const bool warn = h.matchPhase == 1;
      Rectangle g = {cx - 92.0f * s, roundBottom + 8.0f * s, 184.0f * s, 40.0f * s};
      const float gy = g.y + g.height * 0.5f;
      DrawRectangleRounded(g, 0.5f, 8, Fade(warn ? Color{70, 60, 10, 255} : kPanelBg, 0.85f));
      if (warn) DrawRectangleRoundedLinesEx(g, 0.5f, 8, 2.5f * s, Fade(kHpYellow, 0.3f + 0.7f * pulse));
      DrawGlyph(GlyphGas, g.x + 26.0f * s, gy, 30.0f * s * (warn ? 1.0f + 0.15f * pulse : 1.0f), Color{150, 240, 100, 255});
      FormatClock(buf, sizeof(buf), h.gasWarn);
      const int fs = (int)(19.0f * s);
      TextShadow(buf, g.x + 48.0f * s, gy - (float)fs * 0.5f, fs, warn ? kHpYellow : WHITE, s);
      if (warn) {
        DrawArrow(g.x + g.width - 40.0f * s, gy - 3.0f * s * pulse, -1.5708f, 32.0f * s, kHpYellow);
      } else {
        DrawItemIcon(ItemShovel, g.x + g.width - 68.0f * s, gy, 30.0f * s);
        DrawArrow(g.x + g.width - 45.0f * s, gy, 0, 14.0f * s, WHITE);
        DrawItemIcon(ItemBlocks, g.x + g.width - 22.0f * s, gy, 29.0f * s);
      }
      roundBottom = g.y + g.height;
    }
  }

  // (4c) Height meter (right): the gas climbing in a tube, me next to it, and a ring counting to the next rise
  if (h.gasActive) {
    const float mh = 230.0f * s, mw = 22.0f * s;
    const float x = (float)W - margin - 30.0f * s, y0 = cy - mh * 0.5f;
    const float lo = -2.0f, hi = std::fmax(36.0f, std::fmax(h.viewY, h.gasLevel) + 8.0f);
    auto at = [&](float wy) { return y0 + mh * (1.0f - Clamp01((wy - lo) / (hi - lo))); };
    const bool danger = !h.spectating && h.viewY - h.gasLevel < 6.0f;
    DrawRectangleRounded({x - mw * 0.5f - 4.0f * s, y0 - 4.0f * s, mw + 8.0f * s, mh + 8.0f * s}, 0.9f, 10,
                         danger ? Fade(kHpRed, 0.45f + 0.45f * pulse) : Fade(kPanelBg, 0.8f));
    DrawRectangleRounded({x - mw * 0.5f, y0, mw, mh}, 0.9f, 10, Color{48, 54, 92, 255});
    const float gy = std::fmin(at(h.gasLevel), y0 + mh - mw);
    DrawRectangleRounded({x - mw * 0.5f, gy, mw, y0 + mh - gy}, 0.9f, 10, Color{112, 214, 66, 255});
    for (int i = 0; i < 3; ++i) {  // bubbles
      const float k = std::fmod(now * 0.35f + (float)i * 0.37f, 1.0f);
      const float by = y0 + mh - 6.0f * s - k * (y0 + mh - gy - 8.0f * s);
      if (by > gy + 3.0f * s) DrawCircleV({x + (float)(i - 1) * 5.0f * s, by}, 2.5f * s, Color{200, 255, 160, 200});
    }
    if (!h.spectating) {  // me
      const float my = at(h.viewY);
      DrawArrow(x - 25.0f * s, my, 0, 22.0f * s, danger ? kHpRed : WHITE);
      DrawGlyph(GlyphPerson, x - 50.0f * s, my, 25.0f * s, Color{14, 10, 30, 200});
      DrawGlyph(GlyphPerson, x - 50.0f * s, my, 21.0f * s, danger ? Color{255, 150, 140, 255} : WHITE);
    }
    const float ry = y0 + mh + 34.0f * s;
    const bool soon = h.gasRiseIn >= 0 && h.gasRiseIn < 10.0f;
    const Color gc = soon ? kHpYellow : Color{150, 240, 100, 255};
    DrawCircleV({x, ry}, 23.0f * s, Fade(kPanelBg, 0.85f));
    if (h.gasRiseIn >= 0) DrawProgressRing(x, ry, 24.0f * s, 4.5f * s, 1.0f - h.gasRiseIn / kGasInterval, gc);
    DrawGlyph(GlyphGas, x, ry, 27.0f * s * (soon ? 1.0f + 0.15f * pulse : 1.0f), gc);
  }

  // Knocked over: stars circling; in a bubble: the key that pops you out
  if (h.knocked) DrawGlyph(GlyphStars, cx, cy - 96.0f * s, 74.0f * s, Color{255, 214, 74, 255});
  else if (h.inBubble) {
    DrawKey(cx, cy + 84.0f * s, 34.0f * s, "SPACE", pulse, true);
    DrawArrow(cx, cy + 48.0f * s - 5.0f * s * pulse, -1.5708f, 26.0f * s, Color{220, 190, 255, 255});
  }

  // (4d) Training guide
  if (h.tut) DrawTrainingGuide(h, s, hotX, hotY, slot, slotGap);

  // (4e) Countdown number
  if (h.countdownNumber > 0) {
    char nb[8];
    snprintf(nb, sizeof(nb), "%d", h.countdownNumber);
    int nsz = (int)(130.0f * s);
    int nw = MeasureText(nb, nsz);
    TextOutlined(nb, cx - (float)nw * 0.5f, cy - (float)nsz * 0.8f, nsz, kGold, s * 2.0f);
  }

  // (4f) Item received: it pops up big on a sunburst, with its name
  if (h.popupT > 0.0f && !h.tut) {
    const float a = Clamp01(h.popupT), y = cy + 128.0f * s + (1.0f - a) * 14.0f * s, r = 40.0f * s;
    const Color col = h.popupFull ? kHpRed : ItemCol(h.popupItem);
    if (!h.popupFull)
      for (int i = 0; i < 10; ++i) {
        const float g = now * 0.8f + (float)i * 0.6283f;
        const Vector2 t1 = {cx + cosf(g) * r * 1.5f, y + sinf(g) * r * 1.5f}, t2 = {cx + cosf(g + 0.28f) * r * 1.5f, y + sinf(g + 0.28f) * r * 1.5f};
        DrawTriangle({cx, y}, t2, t1, Fade(kGold, 0.32f * a));
      }
    DrawCircleV({cx, y}, r, Fade(kPanelBg, 0.85f * a));
    DrawRing({cx, y}, r - 4.0f * s, r, 0, 360, 36, Fade(col, a));
    if (a > 0.4f) DrawItemIcon(h.popupItem, cx, y, 58.0f * s);
    if (h.popupFull) DrawGlyph(GlyphCross, cx, y, 62.0f * s, Fade(kHpRed, a));
    char buf[48];
    if (h.popupCount > 1) snprintf(buf, sizeof(buf), "%s  x%d", GetItemInfo(h.popupItem).name, h.popupCount);
    else snprintf(buf, sizeof(buf), "%s", GetItemInfo(h.popupItem).name);
    const int fs = (int)(18.0f * s);
    if (!h.popupFull) TextOutlined(buf, cx - (float)MeasureText(buf, fs) * 0.5f, y + r + 6.0f * s, fs, Fade(WHITE, a), s * 0.6f);
  }

  // (5) My score (top right): trophies and skulls. The signal icon only shows when something is wrong.
  const float trW = 132.0f * s;
  Rectangle trp = {(float)W - margin - trW, margin, trW, 40.0f * s};
  if (!h.tut) {
    DrawRectangleRounded(trp, 0.5f, 8, Fade(kPanelBg, 0.78f));
    char buf[16];
    const float y = trp.y + trp.height * 0.5f;
    const int fs = (int)(19.0f * s);
    DrawGlyph(GlyphTrophy, trp.x + 22.0f * s, y, 25.0f * s, kGold);
    snprintf(buf, sizeof(buf), "%d", h.wins);
    TextShadow(buf, trp.x + 39.0f * s, y - (float)fs * 0.5f, fs, WHITE, s);
    DrawGlyph(GlyphSkull, trp.x + 84.0f * s, y, 25.0f * s, Color{255, 140, 120, 255});
    snprintf(buf, sizeof(buf), "%d", h.kills);
    TextShadow(buf, trp.x + 101.0f * s, y - (float)fs * 0.5f, fs, WHITE, s);
  }
  if (!h.connected) DrawGlyph(GlyphNoSignal, trp.x - 24.0f * s, trp.y + 20.0f * s, 30.0f * s, Fade(kHpRed, 0.4f + 0.6f * pulse));

  // (6) Feed under it: [who] picture [whom], fading out between 4 and 5 seconds
  if (!h.tut) {
    float fy = trp.y + trp.height + 8.0f * s;
    const int fs = (int)(14.0f * s);
    for (int i = 0; i < h.feedCount && i < 5; ++i) {
      const FeedLine& f = h.feed[i];
      const float a = f.age > 4.0f ? Clamp01(5.0f - f.age) : 1.0f;
      if (a <= 0.0f) continue;
      const float lw = f.left[0] ? (float)MeasureText(f.left, fs) + 6.0f * s : 0.0f;
      const float rw = f.right[0] ? (float)MeasureText(f.right, fs) + 6.0f * s : 0.0f;
      const float ic = 24.0f * s, w = lw + rw + ic + 20.0f * s;
      Rectangle lp = {(float)W - margin - w, fy, w, 30.0f * s};
      DrawRectangleRounded(lp, 0.5f, 6, Fade(kPanelBg, 0.7f * a));
      const float ty = fy + (lp.height - (float)fs) * 0.5f;
      if (f.left[0]) TextShadow(f.left, lp.x + 10.0f * s, ty, fs, Fade(NameColor(f.leftC), a), s);
      if (a > 0.4f) DrawIconCode(f.icon, lp.x + 10.0f * s + lw + ic * 0.5f, fy + lp.height * 0.5f, ic, WHITE, a);
      if (f.right[0]) TextShadow(f.right, lp.x + 16.0f * s + lw + ic, ty, fs, Fade(NameColor(f.rightC), a), s);
      fy += lp.height + 4.0f * s;
    }
  }

  // (11) Restart vote (left middle): the restart picture in a timer ring, Y = check, N = cross, dots = votes
  if (h.voteLeft > 0.0f) {
    const float pw = 214.0f * s, ph = 150.0f * s;
    Rectangle p = {margin, cy - ph * 0.5f - 40.0f * s, pw, ph};
    Panel(p, 0.85f);
    const float rx = p.x + pw * 0.5f;
    DrawProgressRing(rx, p.y + 40.0f * s, 29.0f * s, 5.0f * s, h.voteLeft / kVoteTime, kGold);
    DrawGlyph(GlyphRestart, rx, p.y + 40.0f * s, 34.0f * s, kGold);
    const int need = h.voteNeed > 0 ? (h.voteNeed > 10 ? 10 : h.voteNeed) : 1;
    for (int i = 0; i < need; ++i) {
      const float x = rx + ((float)i - (float)(need - 1) * 0.5f) * 18.0f * s;
      DrawCircleV({x, p.y + 84.0f * s}, 6.5f * s, i < h.voteYes ? kHpGreen : Fade(WHITE, 0.25f));
    }
    const float ya = h.myVote == 0 ? 0.35f : 1.0f, na = h.myVote == 1 ? 0.35f : 1.0f, ky = p.y + 120.0f * s;
    DrawKey(p.x + 34.0f * s, ky, 32.0f * s, "Y", h.myVote == 1 ? 1.0f : 0.0f, h.myVote < 0, ya);
    DrawGlyph(GlyphCheck, p.x + 74.0f * s, ky, 30.0f * s, Fade(kHpGreen, ya));
    DrawKey(p.x + 136.0f * s, ky, 32.0f * s, "N", h.myVote == 0 ? 1.0f : 0.0f, false, na);
    DrawGlyph(GlyphCross, p.x + 178.0f * s, ky, 28.0f * s, Fade(kHpRed, na));
  }

  // (12) Controls card (first match, or H): key -> picture, no words
  if (h.controlsT > 0.0f && h.voteLeft <= 0.0f) {
    const float a = Clamp01(h.controlsT), rowH = 48.0f * s, pw = 190.0f * s;
    const int n = 7;
    Rectangle p = {margin, cy - rowH * (float)n * 0.5f - 34.0f * s, pw, rowH * (float)n + 12.0f * s};
    Panel(p, 0.8f * a);
    const float kx = p.x + 60.0f * s, ix = p.x + pw - 40.0f * s, kh = 25.0f * s, isz = 34.0f * s;
    for (int i = 0; i < n; ++i) {
      const float y = p.y + 6.0f * s + rowH * ((float)i + 0.5f);
      if (i) DrawRectangleRec({p.x + 16.0f * s, y - rowH * 0.5f, pw - 32.0f * s, 1.0f}, Fade(WHITE, 0.10f * a));
      switch (i) {
        case 0: DrawWasd(kx, y, 19.0f * s, 0, 0, a); DrawGlyph(GlyphMove, ix, y, isz, Fade(WHITE, a)); break;
        case 1: DrawKey(kx, y, kh, "SPACE", 0, false, a); DrawGlyph(GlyphJump, ix, y, isz, Fade(WHITE, a)); break;
        case 2: DrawKey(kx, y, kh, "SHIFT", 0, false, a); DrawGlyph(GlyphSprint, ix, y, isz, Fade(WHITE, a)); break;
        case 3: DrawMouse(kx, y, 36.0f * s, MouseLeft, 0.3f, a); if (a > 0.5f) DrawItemIcon(ItemShovel, ix, y, isz); break;
        case 4: DrawMouse(kx, y, 36.0f * s, MouseRight, 0.3f, a); if (a > 0.5f) DrawItemIcon(ItemBlocks, ix, y, isz); break;
        case 5: DrawMouse(kx, y, 36.0f * s, MouseWheel, pulse, a); DrawGlyph(GlyphSlots, ix, y, isz, Fade(WHITE, a)); break;
        default: DrawKey(kx, y, kh, "G", 0, false, a); DrawGlyph(GlyphThrow, ix, y, isz, Fade(WHITE, a)); break;
      }
    }
  }

  // (8) Big message: a picture first, one word at most
  if (h.centerTitle || h.centerIcon) {
    const float top = (float)H * 0.27f;
    float ty = top;
    if (h.centerIcon) {
      const float off = h.centerIcon2 ? 52.0f * s : 0.0f, iy = top - 8.0f * s;
      DrawCircleV({cx - off, iy}, 56.0f * s, Fade(Color{14, 10, 30, 255}, 0.7f));
      DrawRing({cx - off, iy}, 51.0f * s, 56.0f * s, 0, 360, 40, h.centerColor);
      DrawIconCode(h.centerIcon, cx - off, iy, 72.0f * s * (1.0f + 0.05f * pulse), h.centerColor);
      if (h.centerIcon2) {
        DrawCircleV({cx + off, iy}, 42.0f * s, Fade(Color{14, 10, 30, 255}, 0.7f));
        DrawIconCode(h.centerIcon2, cx + off, iy, 58.0f * s, WHITE);
      }
      ty = top + 56.0f * s;
    }
    if (h.centerTitle && h.centerTitle[0]) {
      const int tsz = (int)(46.0f * s);
      TextOutlined(h.centerTitle, cx - (float)MeasureText(h.centerTitle, tsz) * 0.5f, ty, tsz, h.centerColor, s);
      ty += 56.0f * s;
    }
    if (h.centerWho && h.centerWho[0]) {
      const int fs = (int)(24.0f * s);
      TextOutlined(h.centerWho, cx - (float)MeasureText(h.centerWho, fs) * 0.5f, ty, fs, h.centerWhoC, s * 0.8f);
      ty += 36.0f * s;
    }
    if (h.centerRing >= 0) {  // back in n seconds
      const float ry = ty + 36.0f * s;
      char nb[8];
      snprintf(nb, sizeof(nb), "%d", (int)std::ceil(h.centerRing));
      const int fs = (int)(28.0f * s);
      DrawCircleV({cx, ry}, 32.0f * s, Fade(kPanelBg, 0.8f));
      DrawProgressRing(cx, ry, 33.0f * s, 6.0f * s, 1.0f - h.centerRing / h.centerRingMax, kHpGreen);
      TextCentered(nb, cx, ry - (float)fs * 0.5f, fs, WHITE, s);
    } else if (h.centerEye) {
      DrawGlyph(GlyphEye, cx, ty + 24.0f * s, 52.0f * s, Fade(WHITE, 0.6f + 0.4f * pulse));
    }
  }

  // (9) Scoreboard (Tab held, and on the winner screen): pictures as column heads
  if (h.showScoreboard) {
    const float pw = 520.0f * s, rowH = 34.0f * s;
    const float ph = 66.0f * s + rowH * (float)(h.rowCount > 0 ? h.rowCount : 1);
    float py = cy - ph * 0.5f + 20.0f * s;
    if (h.centerTitle || h.centerIcon) py = std::fmax(py, (float)H * 0.27f + 122.0f * s);  // under the winner
    if (py + ph > (float)H - 8.0f * s) py = (float)H - 8.0f * s - ph;
    Rectangle p = {cx - pw * 0.5f, py, pw, ph};
    Panel(p, 0.95f);
    const float hy = p.y + 28.0f * s;
    const float colW = p.x + 312.0f * s, colK = p.x + 388.0f * s, colHp = p.x + 464.0f * s;
    if (h.roomCode && h.roomCode[0]) {
      DrawGlyph(h.roomPrivate ? GlyphLock : GlyphGlobe, p.x + 32.0f * s, hy, 26.0f * s, kGold);
      TextShadow(h.roomCode, p.x + 54.0f * s, hy - 11.0f * s, (int)(22.0f * s), kGold, s);
    }
    DrawGlyph(GlyphTrophy, colW, hy, 28.0f * s, kGold);
    DrawGlyph(GlyphSkull, colK, hy, 28.0f * s, Color{255, 140, 120, 255});
    DrawGlyph(GlyphHeart, colHp, hy, 26.0f * s, kHpRed);
    const int fs = (int)(17.0f * s);
    float ry = p.y + 54.0f * s;
    for (int i = 0; i < h.rowCount && i < 10; ++i) {
      const ScoreRow& row = h.rows[i];
      Rectangle hl = {p.x + 10.0f * s, ry, p.width - 20.0f * s, rowH - 3.0f * s};
      DrawRectangleRounded(hl, 0.4f, 6, row.me ? Fade(accent, 0.38f) : Fade(WHITE, i % 2 ? 0.0f : 0.05f));
      const float y = hl.y + hl.height * 0.5f, ty = y - (float)fs * 0.5f;
      const float fade = row.alive ? 1.0f : 0.5f;
      DrawGlyph(row.bot ? GlyphRobot : GlyphPerson, p.x + 32.0f * s, y, 24.0f * s, Fade(SlotColor(row.slot), fade));
      TextShadow(row.name, p.x + 54.0f * s, ty, fs, Fade(WHITE, fade), s);
      TextCentered(TextFormat("%d", row.wins), colW, ty, fs, kGold, s);
      TextCentered(TextFormat("%d", row.kills), colK, ty, fs, WHITE, s);
      if (row.alive) Bar({colHp - 26.0f * s, y - 5.0f * s, 52.0f * s, 10.0f * s}, (float)row.hp / (float)(h.maxHp > 0 ? h.maxHp : 100), kHpGreen);
      else DrawGlyph(GlyphSkull, colHp, y, 20.0f * s, Fade(WHITE, 0.5f));
      ry += rowH;
    }
  }

  // (10) Debug overlay (top left), panel sized to the widest line.
  if (h.showDebug) {
    int dsz = (int)(15.0f * s);
    float lineH = (float)dsz + 4.0f * s;
    float pad = 10.0f * s;
    char buf[160];
    int maxW = 0;
    for (int i = 0; i < kDebugLines; ++i) {
      DebugLine(h.dbg, i, buf, (int)sizeof(buf));
      int w = MeasureText(buf, dsz);
      if (w > maxW) maxW = w;
    }
    Rectangle p = {margin, margin, (float)maxW + pad * 2.0f, lineH * (float)kDebugLines + pad * 2.0f};
    Panel(p, 0.7f);
    float ty = p.y + pad;
    for (int i = 0; i < kDebugLines; ++i) {
      DebugLine(h.dbg, i, buf, (int)sizeof(buf));
      TextShadow(buf, p.x + pad, ty, dsz, Fade(WHITE, 0.9f), s);
      ty += lineH;
    }
  }
}

}  // namespace bf::ui

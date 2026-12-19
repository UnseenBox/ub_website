// hud.cpp - 2D HUD rendering for Blockfall (raylib 5.5).
// Implements bf::ui::DrawHud: crosshair, health, 9-slot inventory with item icons, buffs, round bar with the
// round clock, gas line, item pop-up, scores, kill feed, restart vote, controls card, center messages and the
// F3 debug overlay. Text uses the embedded HUD font (ui/font.h). Pure raylib 2D drawing, no heap allocation.

#include "hud.h"

#include <cmath>
#include <cstdio>

#include "ui/font.h"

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
Color MixC(Color a, Color b, float t) {
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  return Color{(unsigned char)(a.r + (b.r - a.r) * t), (unsigned char)(a.g + (b.g - a.g) * t),
               (unsigned char)(a.b + (b.b - a.b) * t), 255};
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

// A keyboard key cap with a label; returns its width.
float Keycap(float x, float y, const char* label, float s, float alpha) {
  int fsz = (int)(13.0f * s);
  float w = (float)MeasureText(label, fsz) + 14.0f * s;
  if (w < 24.0f * s) w = 24.0f * s;
  float h = 24.0f * s;
  DrawRectangleRounded({x, y + 2.0f * s, w, h}, 0.3f, 6, Fade(Color{8, 8, 18, 255}, 0.8f * alpha));
  DrawRectangleRounded({x, y, w, h}, 0.3f, 6, Fade(Color{236, 238, 248, 255}, alpha));
  FText(label, x + (w - (float)MeasureText(label, fsz)) * 0.5f, y + (h - (float)fsz) * 0.5f, (float)fsz,
        Fade(Color{30, 32, 54, 255}, alpha));
  return w;
}

// Small heart icon (health panel).
void Heart(float cx, float cy, float r, Color c) {
  DrawCircleV({cx - r * 0.5f, cy - r * 0.2f}, r * 0.56f, c);
  DrawCircleV({cx + r * 0.5f, cy - r * 0.2f}, r * 0.56f, c);
  DrawTriangle({cx - r * 1.04f, cy}, {cx, cy + r * 1.05f}, {cx + r * 1.04f, cy}, c);
  DrawCircleV({cx - r * 0.55f, cy - r * 0.35f}, r * 0.18f, Fade(WHITE, 0.6f));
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
    if (!h.spectating) {
      const char* t = "TOXIC GAS - CLIMB HIGHER!";
      int fs = (int)(28.0f * s);
      TextOutlined(t, cx - (float)MeasureText(t, fs) * 0.5f, cy - 96.0f * s, fs, Color{190, 255, 140, 255}, s);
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

  // (2) Health panel (bottom left): heart, bar with the number inside.
  const float hpH = 52.0f * s;
  if (!h.spectating) {
    Rectangle p = {margin, (float)H - margin - hpH, 250.0f * s, hpH};
    Panel(p, 0.62f);
    float frac = h.maxHp > 0 ? (float)h.hp / (float)h.maxHp : 0.0f;
    Color hc = frac > 0.6f ? kHpGreen : (frac > 0.3f ? kHpYellow : kHpRed);
    bool low = frac <= 0.3f && std::fmod(GetTime(), 0.8) < 0.4;
    Heart(p.x + 26.0f * s, p.y + hpH * 0.5f, 12.0f * s, low ? Color{255, 140, 130, 255} : kHpRed);
    Rectangle bar = {p.x + 48.0f * s, p.y + 14.0f * s, p.width - 62.0f * s, 24.0f * s};
    Bar(bar, frac, hc);
    char buf[32];
    snprintf(buf, sizeof(buf), "%d", h.hp);
    int fs = (int)(18.0f * s);
    TextShadow(buf, bar.x + 10.0f * s, bar.y + (bar.height - (float)fs) * 0.5f, fs, WHITE, s);
  }

  // (3) Inventory hotbar (bottom center): 9 slots with icons and counts. Spectators get a help panel.
  if (h.spectating) {
    const char* msg = "SPECTATING   WASD fly   Space up   Shift down";
    int fsz = (int)(16.0f * s);
    int w = MeasureText(msg, fsz);
    Rectangle p = {cx - (float)w * 0.5f - 18.0f * s, (float)H - margin - 42.0f * s, (float)w + 36.0f * s, 40.0f * s};
    Panel(p, 0.62f);
    TextShadow(msg, cx - (float)w * 0.5f, p.y + (p.height - (float)fsz) * 0.5f, fsz, WHITE, s);
  } else {
    const float slot = 54.0f * s;
    const float gap = 5.0f * s;
    const float total = slot * (float)kInvSlots + gap * (float)(kInvSlots - 1);
    const float baseX = cx - total * 0.5f;
    const float baseY = (float)H - margin - slot - 6.0f * s;
    Panel({baseX - 8.0f * s, baseY - 8.0f * s, total + 16.0f * s, slot + 16.0f * s}, 0.5f);
    for (int i = 0; i < kInvSlots; ++i) {
      const bool sel = (i == h.selected);
      const float raise = sel ? 6.0f * s : 0.0f;
      Rectangle r = {baseX + (float)i * (slot + gap), baseY - raise, slot, slot};
      if (sel) DrawRectangleRounded({r.x - 4.0f * s, r.y - 4.0f * s, r.width + 8.0f * s, r.height + 8.0f * s}, 0.25f, 8,
                                    Fade(accent, 0.35f));
      DrawRectangleRounded(r, 0.2f, 8, sel ? Color{58, 62, 96, 235} : Color{30, 33, 58, 210});
      DrawRectangleRounded({r.x + 2.0f * s, r.y + 2.0f * s, r.width - 4.0f * s, r.height * 0.45f}, 0.3f, 8,
                           Fade(WHITE, sel ? 0.10f : 0.05f));
      const InvSlot& it = h.inv[i];
      if (h.slotPop[i] > 0.0f)  // just grew: bright flash behind the icon
        DrawRectangleRounded(r, 0.2f, 8, Fade(Color{255, 230, 120, 255}, 0.45f * h.slotPop[i]));
      if (it.count > 0 && it.item != ItemNone) {
        DrawItemIcon(it.item, r.x + r.width * 0.5f, r.y + r.height * 0.52f, slot * 0.78f * (1.0f + 0.3f * h.slotPop[i]));
        if (it.count > 1) {
          char cb[8];
          snprintf(cb, sizeof(cb), "%d", it.count);
          int fsz = (int)(15.0f * s);
          int cw = MeasureText(cb, fsz);
          TextShadow(cb, r.x + r.width - (float)cw - 5.0f * s, r.y + r.height - (float)fsz - 3.0f * s, fsz, WHITE, s);
        }
      }
      char kb[4];
      snprintf(kb, sizeof(kb), "%d", i + 1);
      TextShadow(kb, r.x + 5.0f * s, r.y + 3.0f * s, (int)(12.0f * s), Fade(WHITE, sel ? 0.9f : 0.5f), s);
      DrawRectangleRoundedLinesEx(r, 0.2f, 8, sel ? 3.0f * s : 1.0f * s, sel ? accent : Fade(WHITE, 0.16f));
      if (i == kInvSlots - 1) {  // pickup toasts stacked above the right end of the hotbar
        int row = 0;
        for (int k = 0; k < 4; ++k) {
          if (h.toastAge[k] < 0 || h.toastAge[k] > 2.2f || h.toastItem[k] <= 0) continue;
          const float a = h.toastAge[k];
          const float alpha = a < 0.15f ? a / 0.15f : (a > 1.7f ? 1.0f - (a - 1.7f) / 0.5f : 1.0f);
          const float ty = baseY - 30.0f * s - (float)row * 34.0f * s - a * 10.0f * s;
          const float tx = r.x + r.width - 150.0f * s;
          char tb[48];
          snprintf(tb, sizeof(tb), "+%d %s", h.toastCount[k], GetItemInfo(h.toastItem[k]).name);
          Rectangle tp = {tx, ty, 150.0f * s, 30.0f * s};
          DrawRectangleRounded(tp, 0.4f, 8, Fade(Color{20, 24, 44, 255}, 0.7f * alpha));
          DrawItemIcon(h.toastItem[k], tx + 16.0f * s, ty + 15.0f * s, 24.0f * s);
          TextShadow(tb, tx + 32.0f * s, ty + 7.0f * s, (int)(15.0f * s), Fade(Color{255, 235, 140, 255}, alpha), s);
          ++row;
        }
      }
      // cooldown bar under the selected slot
      if (sel && h.useReady < 1.0f) {
        Rectangle cb = {r.x + 4.0f * s, r.y + r.height + 3.0f * s, (r.width - 8.0f * s) * Clamp01(h.useReady), 3.0f * s};
        DrawRectangleRec(cb, accent);
      }
    }
    // selected item name above the hotbar
    if (h.selectedNameT > 0.0f && h.selected >= 0 && h.selected < kInvSlots) {
      const InvSlot& it = h.inv[h.selected];
      const char* nm = (it.count > 0) ? GetItemInfo(it.item).name : "Fists";
      float a = Clamp01(h.selectedNameT);
      int fs = (int)(18.0f * s);
      int w = MeasureText(nm, fs);
      Rectangle np = {cx - (float)w * 0.5f - 12.0f * s, baseY - 44.0f * s, (float)w + 24.0f * s, 28.0f * s};
      DrawRectangleRounded(np, 0.5f, 8, Fade(kPanelBg, 0.55f * a));
      TextShadow(nm, cx - (float)w * 0.5f, np.y + (np.height - (float)fs) * 0.5f, fs, Fade(WHITE, a), s);
    }
  }

  // (4) Active buffs (bottom left, above the health panel)
  if (!h.spectating) {
    float by = (float)H - margin - hpH - 36.0f * s;
    const int fsz = (int)(15.0f * s);
    for (int b = 0; b < BuffCount; ++b) {
      const float left = h.buffLeft[b];
      if (left <= 0.0f) continue;
      bool blinkOff = left < 3.0f && std::fmod(left, 0.4f) < 0.2f;
      char buf[32];
      snprintf(buf, sizeof(buf), "%s  %ds", BuffName(b), (int)std::ceil(left));
      int w = MeasureText(buf, fsz);
      Rectangle p = {margin, by, (float)w + 44.0f * s, 28.0f * s};
      Panel(p, 0.6f);
      DrawRectangleRounded({p.x + 8.0f * s, p.y + 6.0f * s, 16.0f * s, 16.0f * s}, 0.35f, 6, ItemCol(ItemSpeedPotion + b));
      TextShadow(buf, p.x + 32.0f * s, p.y + (p.height - (float)fsz) * 0.5f, fsz, blinkOff ? Fade(WHITE, 0.35f) : WHITE, s);
      by -= 32.0f * s;
    }
  }

  // (4b) Round bar (top center): round number | round clock | alive players, next-item bar underneath.
  //      Hidden in the training (no rounds there).
  float roundBottom = margin;
  if (!h.tutTitle) {
    char left[32], mid[32], right[32], sub[48];
    left[0] = mid[0] = right[0] = sub[0] = '\0';
    Color midCol = WHITE;
    float frac = -1.0f;
    char itemClock[16];
    FormatClock(itemClock, sizeof(itemClock), h.nextItemIn);
    switch (h.roundState) {
      case HudCountdown:
        snprintf(left, sizeof(left), "ROUND %d", h.roundNo);
        snprintf(mid, sizeof(mid), "GET READY");
        midCol = kGold;
        break;
      case HudLive: {
        snprintf(left, sizeof(left), "ROUND %d", h.roundNo);
        FormatClock(mid, sizeof(mid), h.roundTimeLeft);
        snprintf(right, sizeof(right), "%d ALIVE", h.alivePlayers);
        snprintf(sub, sizeof(sub), "Next item  %s", itemClock);
        frac = 1.0f - h.nextItemIn / kItemIntervalHud;
        bool hurry = h.roundTimeLeft < 30.0f;
        midCol = hurry ? (std::fmod(h.roundTimeLeft, 1.0f) < 0.5f ? kHpRed : WHITE) : WHITE;
        break;
      }
      case HudOver:
        snprintf(left, sizeof(left), "ROUND %d", h.roundNo);
        snprintf(mid, sizeof(mid), "OVER");
        snprintf(right, sizeof(right), "next in %d", (int)std::ceil(h.roundTimeLeft));
        midCol = kGold;
        break;
      default:
        snprintf(mid, sizeof(mid), "WARM-UP");
        snprintf(sub, sizeof(sub), "Next item  %s", itemClock);
        frac = 1.0f - h.nextItemIn / kItemIntervalHud;
        midCol = Color{190, 214, 255, 255};
        break;
    }
    const int msz = (int)(30.0f * s), ssz = (int)(14.0f * s), lsz = (int)(15.0f * s);
    float pw = 330.0f * s;
    float ph = (frac >= 0.0f ? 74.0f : 52.0f) * s;
    Rectangle p = {cx - pw * 0.5f, margin, pw, ph};
    Panel(p, 0.66f);
    TextCentered(mid, cx, p.y + 9.0f * s, msz, midCol, s);
    if (left[0]) TextShadow(left, p.x + 16.0f * s, p.y + 18.0f * s, lsz, kMuted, s);
    if (right[0]) {
      int rw = MeasureText(right, lsz);
      TextShadow(right, p.x + p.width - 16.0f * s - (float)rw, p.y + 18.0f * s, lsz, kMuted, s);
    }
    if (frac >= 0.0f) {
      bool soon = h.nextItemIn < 5.0f;
      Rectangle bar = {p.x + 16.0f * s, p.y + p.height - 15.0f * s, p.width - 32.0f * s, 6.0f * s};
      Bar(bar, frac, soon ? kHpYellow : kGold);
      Color icol = soon ? (std::fmod(h.nextItemIn, 0.5f) < 0.25f ? kHpYellow : WHITE) : Fade(WHITE, 0.8f);
      TextCentered(sub, cx, bar.y - (float)ssz - 5.0f * s, ssz, icol, s);
    }
    roundBottom = p.y + p.height;
    // toxic gas line under the round bar
    if (h.gasActive) {
      char gb[64], gc[16];
      FormatClock(gc, sizeof(gc), h.gasRiseIn);
      if (h.gasRiseIn < 0) snprintf(gb, sizeof(gb), "TOXIC GAS  height %d  -  stopped rising", (int)std::lround(h.gasLevel));
      else snprintf(gb, sizeof(gb), "TOXIC GAS  height %d  -  rises in %s", (int)std::lround(h.gasLevel), gc);
      const int gsz = (int)(14.0f * s);
      int gw = MeasureText(gb, gsz);
      Rectangle gp = {cx - (float)gw * 0.5f - 16.0f * s, roundBottom + 6.0f * s, (float)gw + 32.0f * s, 26.0f * s};
      DrawRectangleRounded(gp, 0.5f, 8, Fade(Color{18, 54, 12, 255}, 0.82f));
      DrawRectangleRoundedLinesEx(gp, 0.5f, 8, 1.5f * s, Color{120, 255, 90, 200});
      bool soon = h.gasRiseIn >= 0 && h.gasRiseIn < 10.0f && std::fmod(h.gasRiseIn, 0.5f) < 0.25f;
      TextShadow(gb, cx - (float)gw * 0.5f, gp.y + (gp.height - (float)gsz) * 0.5f, gsz,
                 soon ? kHpYellow : Color{160, 255, 130, 255}, s);
      roundBottom = gp.y + gp.height;
    } else if (h.gasWarn >= 0.0f && h.roundState == HudLive) {
      // before the gas: gather phase, then a blinking warning
      char gb[64], gc[16];
      FormatClock(gc, sizeof(gc), h.gasWarn);
      const bool warn = h.matchPhase == 1;
      if (warn) snprintf(gb, sizeof(gb), "GAS IN %s  -  GET UP HIGH!", gc);
      else snprintf(gb, sizeof(gb), "GATHER BLOCKS  -  gas in %s", gc);
      const int gsz = (int)(15.0f * s);
      int gw = MeasureText(gb, gsz);
      Rectangle gp = {cx - (float)gw * 0.5f - 16.0f * s, roundBottom + 6.0f * s, (float)gw + 32.0f * s, 28.0f * s};
      bool blink = warn && std::fmod(h.gasWarn, 0.6f) < 0.3f;
      DrawRectangleRounded(gp, 0.5f, 8, Fade(warn ? Color{70, 60, 10, 255} : Color{18, 40, 30, 255}, 0.85f));
      DrawRectangleRoundedLinesEx(gp, 0.5f, 8, 1.5f * s, warn ? kHpYellow : Color{140, 220, 170, 200});
      TextShadow(gb, cx - (float)gw * 0.5f, gp.y + (gp.height - (float)gsz) * 0.5f, gsz,
                 blink ? kHpYellow : (warn ? WHITE : Color{190, 240, 210, 255}), s);
      roundBottom = gp.y + gp.height;
    }
  }

  // Knocked over: a short hint in the middle of the screen
  if (h.knocked) TextCentered("KNOCKED!", cx, cy - 120.0f * s, (int)(34.0f * s), Color{255, 200, 80, 255}, s);

  // Tutorial objective card (left middle): step, title, one line, progress bar
  if (h.tutTitle && h.tutTitle[0]) {
    const float cw = 360.0f * s, ch = (h.tutProgress >= 0.0f ? 108.0f : 92.0f) * s;
    Rectangle c = {margin, (float)H * 0.30f, cw, ch};
    Color edge = MixC(kGold, Color{110, 255, 140, 255}, h.tutDone);
    DrawRectangleRounded(c, 0.18f, 8, Fade(kPanelBg, 0.82f));
    DrawRectangleRoundedLinesEx(c, 0.18f, 8, 2.5f * s, edge);
    char st[32];
    snprintf(st, sizeof(st), "TRAINING  %d / %d", h.tutStep, h.tutSteps);
    TextShadow(st, c.x + 16.0f * s, c.y + 10.0f * s, (int)(13.0f * s), kMuted, s);
    TextShadow(h.tutTitle, c.x + 16.0f * s, c.y + 28.0f * s, (int)(24.0f * s), h.tutDone > 0.1f ? Color{140, 255, 160, 255} : WHITE, s);
    if (h.tutText) TextShadow(h.tutText, c.x + 16.0f * s, c.y + 60.0f * s, (int)(16.0f * s), Color{225, 230, 240, 255}, s);
    if (h.tutProgress >= 0.0f) Bar({c.x + 16.0f * s, c.y + ch - 18.0f * s, cw - 32.0f * s, 7.0f * s}, h.tutProgress, kGold);
  }

  // (4c) Countdown number
  if (h.countdownNumber > 0) {
    char nb[8];
    snprintf(nb, sizeof(nb), "%d", h.countdownNumber);
    int nsz = (int)(130.0f * s);
    int nw = MeasureText(nb, nsz);
    TextOutlined(nb, cx - (float)nw * 0.5f, cy - (float)nsz * 0.8f, nsz, kGold, s * 2.0f);
  }

  // (4d) Item received pop-up under the crosshair
  if (h.popupT > 0.0f) {
    float a = Clamp01(h.popupT);
    float y = cy + 70.0f * s + (1.0f - a) * 14.0f * s;
    char buf[64];
    if (h.popupFull) snprintf(buf, sizeof(buf), "Inventory full!");
    else if (h.popupCount > 1) snprintf(buf, sizeof(buf), "+ %d %s", h.popupCount, GetItemInfo(h.popupItem).name);
    else snprintf(buf, sizeof(buf), "+ %s", GetItemInfo(h.popupItem).name);
    int fsz = (int)(22.0f * s);
    int tw = MeasureText(buf, fsz);
    float icon = 40.0f * s;
    float pw = icon + (float)tw + 44.0f * s;
    Rectangle p = {cx - pw * 0.5f, y, pw, icon + 14.0f * s};
    DrawRectangleRounded(p, 0.3f, 8, Fade(kPanelBg, 0.72f * a));
    DrawRectangleRoundedLinesEx(p, 0.3f, 8, 2.0f * s, Fade(h.popupFull ? kHpRed : ItemCol(h.popupItem), a));
    if (!h.popupFull) DrawItemIcon(h.popupItem, p.x + 12.0f * s + icon * 0.5f, p.y + p.height * 0.5f, icon);
    const char* tag = h.popupFull ? "" : ItemTagline(h.popupItem);
    if (tag[0]) {
      TextShadow(buf, p.x + icon + 28.0f * s, p.y + 6.0f * s, fsz, Fade(WHITE, a), s);
      TextShadow(tag, p.x + icon + 28.0f * s, p.y + 8.0f * s + (float)fsz, (int)(15.0f * s), Fade(ItemCol(h.popupItem), a), s);
    } else {
      TextShadow(buf, p.x + icon + 28.0f * s, p.y + (p.height - (float)fsz) * 0.5f, fsz,
                 Fade(h.popupFull ? kHpRed : WHITE, a), s);
    }
  }

  // (5) Players / W-K-D / connection panel (top right).
  float trW = 196.0f * s;
  Rectangle trp = {(float)W - margin - trW, margin, trW, 74.0f * s};
  Panel(trp, 0.62f);
  {
    char buf[48];
    float px = trp.x + 14.0f * s;
    float py = trp.y + 10.0f * s;
    snprintf(buf, sizeof(buf), "%d / %d players", h.players, h.maxPlayers);
    TextShadow(buf, px, py, (int)(15.0f * s), WHITE, s);
    // wins / kills / deaths as three small chips
    const char* lab[3] = {"W", "K", "D"};
    int val[3] = {h.wins, h.kills, h.deaths};
    Color col[3] = {kGold, Color{255, 120, 100, 255}, kMuted};
    float x = px;
    for (int i = 0; i < 3; ++i) {
      snprintf(buf, sizeof(buf), "%s %d", lab[i], val[i]);
      int fs = (int)(14.0f * s);
      float w = (float)MeasureText(buf, fs) + 14.0f * s;
      DrawRectangleRounded({x, py + 24.0f * s, w, 22.0f * s}, 0.5f, 6, Fade(col[i], 0.22f));
      TextShadow(buf, x + 7.0f * s, py + 24.0f * s + (22.0f * s - (float)fs) * 0.5f, fs, col[i], s);
      x += w + 6.0f * s;
    }
    Color dot = h.connected ? Color{70, 220, 90, 255} : Color{230, 70, 70, 255};
    DrawCircle((int)(trp.x + trp.width - 14.0f * s), (int)(py + 7.0f * s), 4.5f * s, dot);
  }

  // (6) Kill feed under the panel, fading out between 4 and 5 seconds.
  {
    float fy = trp.y + trp.height + 8.0f * s;
    int fs = (int)(14.0f * s);
    for (int i = 0; i < h.feedCount && i < 5; ++i) {
      float age = h.feed[i].age;
      float a = 1.0f;
      if (age > 4.0f) a = 1.0f - (age - 4.0f);
      a = Clamp01(a);
      if (a <= 0.0f) continue;
      int w = MeasureText(h.feed[i].text, fs);
      Rectangle lp = {(float)W - margin - (float)w - 16.0f * s, fy, (float)w + 16.0f * s, (float)fs + 10.0f * s};
      DrawRectangleRounded(lp, 0.5f, 6, Fade(kPanelBg, 0.55f * a));
      TextShadow(h.feed[i].text, lp.x + 8.0f * s, fy + 5.0f * s, fs, Fade(h.feed[i].color, a), s);
      fy += lp.height + 4.0f * s;
    }
  }

  // (8) Small note under the round bar, in a rounded panel.
  if (h.topNote) {
    int nsz = (int)(15.0f * s);
    int nw = MeasureText(h.topNote, nsz);
    float pad = 12.0f * s;
    Rectangle np = {cx - (float)nw * 0.5f - pad, roundBottom + 8.0f * s, (float)nw + pad * 2.0f, (float)nsz + 14.0f * s};
    Panel(np, 0.62f);
    TextShadow(h.topNote, cx - (float)nw * 0.5f, np.y + 7.0f * s, nsz, WHITE, s);
    roundBottom = np.y + np.height;
  }

  // (11) Restart vote panel (left middle) or the hint that a vote can be called.
  if (h.voteLeft > 0.0f) {
    float pw = 280.0f * s, ph = 124.0f * s;
    Rectangle p = {margin, cy - ph * 0.5f - 40.0f * s, pw, ph};
    Panel(p, 0.75f);
    DrawRectangleRounded({p.x, p.y, 5.0f * s, p.height}, 0.5f, 4, kGold);
    TextShadow("RESTART ROUND?", p.x + 18.0f * s, p.y + 12.0f * s, (int)(19.0f * s), kGold, s);
    char buf[64];
    snprintf(buf, sizeof(buf), "%ds", (int)std::ceil(h.voteLeft));
    int fs = (int)(15.0f * s);
    TextShadow(buf, p.x + p.width - 16.0f * s - (float)MeasureText(buf, fs), p.y + 14.0f * s, fs, WHITE, s);
    snprintf(buf, sizeof(buf), "called by %s", h.voteCaller && h.voteCaller[0] ? h.voteCaller : "a player");
    TextShadow(buf, p.x + 18.0f * s, p.y + 36.0f * s, (int)(13.0f * s), kMuted, s);
    // yes progress toward the needed count
    Rectangle bar = {p.x + 18.0f * s, p.y + 58.0f * s, p.width - 36.0f * s, 10.0f * s};
    Bar(bar, h.voteNeed > 0 ? (float)h.voteYes / (float)h.voteNeed : 0.0f, kHpGreen);
    snprintf(buf, sizeof(buf), "Yes %d / %d needed     No %d", h.voteYes, h.voteNeed, h.voteNo);
    TextShadow(buf, p.x + 18.0f * s, p.y + 72.0f * s, (int)(13.0f * s), WHITE, s);
    float kx = p.x + 18.0f * s, ky = p.y + 92.0f * s;
    float ya = h.myVote == 0 ? 0.4f : 1.0f, na = h.myVote == 1 ? 0.4f : 1.0f;
    kx += Keycap(kx, ky, "Y", s, ya) + 6.0f * s;
    TextShadow(h.myVote == 1 ? "Yes (voted)" : "Yes", kx, ky + 5.0f * s, (int)(14.0f * s), Fade(kHpGreen, ya), s);
    kx += 96.0f * s;
    kx += Keycap(kx, ky, "N", s, na) + 6.0f * s;
    TextShadow(h.myVote == 0 ? "No (voted)" : "No", kx, ky + 5.0f * s, (int)(14.0f * s), Fade(kHpRed, na), s);
  } else if (h.voteHint) {
    float kx = margin, ky = (float)H - margin - hpH - 36.0f * s - 30.0f * s;
    if (h.spectating) ky = (float)H - margin - 80.0f * s;
    float w = Keycap(kx + 8.0f * s, ky, "V", s, 0.9f);
    TextShadow("vote to restart the round", kx + 16.0f * s + w, ky + 5.0f * s, (int)(13.0f * s), Fade(WHITE, 0.8f), s);
  }

  // (12) Controls card (first join, or H): key caps instead of a wall of text.
  if (h.controlsT > 0.0f) {
    float a = Clamp01(h.controlsT);
    struct Row { const char* keys[4]; const char* what; };
    const Row rows[] = {{{"W", "A", "S", "D"}, "move"},   {{"SPACE"}, "jump"},          {{"SHIFT"}, "sprint"},
                        {{"L-CLICK"}, "use / hold to dig"}, {{"R-CLICK"}, "place a block"}, {{"1-9", "WHEEL"}, "pick an item"},
                        {{"G"}, "throw item"},           {{"TAB"}, "scores"},              {{"V"}, "vote restart"},      {{"H"}, "hide this"}};
    const int n = (int)(sizeof(rows) / sizeof(rows[0]));
    float rowH = 30.0f * s;
    float pw = 270.0f * s, ph = 44.0f * s + rowH * (float)n;
    Rectangle p = {(float)W - margin - pw, cy - ph * 0.5f + 30.0f * s, pw, ph};
    if (p.y < trp.y + trp.height + 110.0f * s) p.y = trp.y + trp.height + 110.0f * s;
    Panel(p, 0.72f * a);
    TextShadow("CONTROLS", p.x + 16.0f * s, p.y + 12.0f * s, (int)(17.0f * s), Fade(kGold, a), s);
    float ry = p.y + 40.0f * s;
    for (int i = 0; i < n; ++i) {
      float kx = p.x + 16.0f * s;
      for (int k = 0; k < 4 && rows[i].keys[k]; ++k) kx += Keycap(kx, ry, rows[i].keys[k], s * 0.9f, a) + 4.0f * s;
      TextShadow(rows[i].what, p.x + 150.0f * s, ry + 4.0f * s, (int)(14.0f * s), Fade(WHITE, a), s);
      ry += rowH;
    }
  }

  // (8) Center title/subtitle.
  if (h.centerTitle) {
    int tsz = (int)(58.0f * s);
    int tw = MeasureText(h.centerTitle, tsz);
    TextOutlined(h.centerTitle, cx - (float)tw * 0.5f, (float)H * 0.28f - (float)tsz * 0.5f, tsz, h.centerColor, s);
    if (h.centerSub) {
      int ssz = (int)(20.0f * s);
      int sw = MeasureText(h.centerSub, ssz);
      Rectangle sp = {cx - (float)sw * 0.5f - 14.0f * s, (float)H * 0.28f + (float)tsz * 0.62f, (float)sw + 28.0f * s,
                      (float)ssz + 14.0f * s};
      DrawRectangleRounded(sp, 0.5f, 8, Fade(kPanelBg, 0.6f));
      TextShadow(h.centerSub, cx - (float)sw * 0.5f, sp.y + 7.0f * s, ssz, Fade(WHITE, 0.92f), s);
    }
  }

  // (9) Scoreboard (Tab held, and on the winner screen).
  if (h.showScoreboard) {
    float pw = 580.0f * s;
    float rowH = 32.0f * s;
    float ph = 100.0f * s + rowH * (float)(h.rowCount > 0 ? h.rowCount : 1);
    Rectangle p = {cx - pw * 0.5f, cy - ph * 0.5f + 20.0f * s, pw, ph};
    Panel(p, 0.85f);
    DrawRectangleRounded({p.x, p.y, p.width, 44.0f * s}, 0.4f, 8, Fade(accent, 0.30f));
    TextCentered(h.roomCode && h.roomCode[0] ? TextFormat("%s ROOM  %s", h.roomPrivate ? "PRIVATE" : "PUBLIC", h.roomCode)
                                               : "SCOREBOARD",
                 cx, p.y + 12.0f * s, (int)(20.0f * s), WHITE, s);

    float colColor = p.x + 22.0f * s;
    float colPlayer = p.x + 52.0f * s;
    float colWins = p.x + 300.0f * s;
    float colK = p.x + 392.0f * s;
    float colD = p.x + 452.0f * s;
    float colHp = p.x + 512.0f * s;
    int hsz = (int)(15.0f * s);
    float hy = p.y + 56.0f * s;
    Color hcol = kMuted;
    TextShadow("PLAYER", colPlayer, hy, (int)(12.0f * s), hcol, s);
    TextShadow("WINS", colWins, hy, (int)(12.0f * s), hcol, s);
    TextShadow("K", colK, hy, (int)(12.0f * s), hcol, s);
    TextShadow("D", colD, hy, (int)(12.0f * s), hcol, s);
    TextShadow("HP", colHp, hy, (int)(12.0f * s), hcol, s);

    float ry = p.y + 80.0f * s;
    for (int i = 0; i < h.rowCount && i < 10; ++i) {
      const ScoreRow& row = h.rows[i];
      Rectangle hl = {p.x + 10.0f * s, ry - 6.0f * s, p.width - 20.0f * s, rowH - 2.0f * s};
      if (row.me) DrawRectangleRounded(hl, 0.4f, 6, Fade(accent, 0.25f));
      else if (i % 2 == 0) DrawRectangleRounded(hl, 0.4f, 6, Fade(WHITE, 0.04f));
      float sq = 14.0f * s;
      DrawRectangleRounded({colColor, ry + (rowH - sq) * 0.5f - 6.0f * s, sq, sq}, 0.3f, 4, SlotColor(row.slot));
      Color nameCol = row.alive ? WHITE : Fade(WHITE, 0.5f);
      TextShadow(row.name, colPlayer, ry, hsz, nameCol, s);
      if (row.bot) {
        int nw = MeasureText(row.name, hsz);
        float bx = colPlayer + (float)nw + 8.0f * s;
        DrawRectangleRounded({bx, ry + 1.0f * s, 30.0f * s, 15.0f * s}, 0.5f, 4, Fade(kMuted, 0.25f));
        TextShadow("BOT", bx + 5.0f * s, ry + 2.0f * s, (int)(11.0f * s), kMuted, s);
      }
      TextShadow(TextFormat("%d", row.wins), colWins, ry, hsz, kGold, s);
      TextShadow(TextFormat("%d", row.kills), colK, ry, hsz, WHITE, s);
      TextShadow(TextFormat("%d", row.deaths), colD, ry, hsz, WHITE, s);
      if (row.alive) TextShadow(TextFormat("%d", row.hp), colHp, ry, hsz, kHpGreen, s);
      else TextShadow("out", colHp, ry, hsz, Fade(WHITE, 0.45f), s);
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

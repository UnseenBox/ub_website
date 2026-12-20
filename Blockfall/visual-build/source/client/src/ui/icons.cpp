#include "ui/icons.h"

#include <cmath>

#include "ui/font.h"
#include "ui/hud.h"

namespace bf::ui {
bool gAzerty = false;
namespace {
constexpr float kTau = 6.2831853f;
const Color kInk{18, 16, 36, 255};

Color A(Color c, float a) { return Fade(c, (float(c.a) / 255.0f) * (a < 0 ? 0 : (a > 1 ? 1 : a))); }
// Triangle in any winding (raylib only draws one).
void Tri(Vector2 a, Vector2 b, Vector2 c, Color col) {
  if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0) DrawTriangle(a, c, b, col);
  else DrawTriangle(a, b, c, col);
}
void Quad(Vector2 a, Vector2 b, Vector2 c, Vector2 d, Color col) { Tri(a, b, c, col); Tri(a, c, d, col); }
void RRect(float x, float y, float w, float h, float round, Color c) { DrawRectangleRounded({x, y, w, h}, round, 6, c); }
// thick line with round ends
void Cap(Vector2 a, Vector2 b, float th, Color c) {
  DrawLineEx(a, b, th, c);
  DrawCircleV(a, th * 0.5f, c);
  DrawCircleV(b, th * 0.5f, c);
}
void Person(float cx, float cy, float u, Color c) {
  DrawCircleV({cx, cy - 2.3f * u}, 1.75f * u, c);
  RRect(cx - 2.7f * u, cy + 0.1f * u, 5.4f * u, 4.0f * u, 0.75f, c);
  DrawRectangleRec({cx - 2.7f * u, cy + 2.2f * u, 5.4f * u, 1.9f * u}, c);
}
// little blocky figure standing with its feet at (x, y)
void Figure(float x, float y, float u, Color c) {
  RRect(x - 1.0f * u, y - 5.6f * u, 2.0f * u, 2.0f * u, 0.3f, c);
  RRect(x - 1.3f * u, y - 3.4f * u, 2.6f * u, 2.0f * u, 0.2f, c);
  DrawRectangleRec({x - 1.1f * u, y - 1.5f * u, 0.9f * u, 1.5f * u}, c);
  DrawRectangleRec({x + 0.2f * u, y - 1.5f * u, 0.9f * u, 1.5f * u}, c);
}
}  // namespace

void DrawArrow(float cx, float cy, float angle, float size, Color fill, float alpha) {
  const float ca = std::cos(angle), sa = std::sin(angle);
  auto P = [&](float x, float y) { return Vector2{cx + (x * ca - y * sa) * size, cy + (x * sa + y * ca) * size}; };
  auto shape = [&](float g, Color c) {
    Tri(P(0.5f + g * 1.5f, 0), P(-0.04f - g, -0.46f - g * 1.7f), P(-0.04f - g, 0.46f + g * 1.7f), c);
    Quad(P(-0.5f - g, -0.19f - g), P(0.0f, -0.19f - g), P(0.0f, 0.19f + g), P(-0.5f - g, 0.19f + g), c);
  };
  shape(0.07f, A(kInk, alpha));
  shape(0.0f, A(fill, alpha));
}

void DrawProgressRing(float cx, float cy, float r, float thick, float frac, Color c, float alpha) {
  frac = frac < 0 ? 0 : (frac > 1 ? 1 : frac);
  DrawRing({cx, cy}, r - thick, r, 0, 360, 40, A(Color{0, 0, 0, 120}, alpha));
  if (frac > 0.002f) DrawRing({cx, cy}, r - thick, r, -90, -90 + 360.0f * frac, 40, A(c, alpha));
}

void DrawGlyph(int glyph, float cx, float cy, float size, Color c) {
  const float u = size / 10.0f;  // the glyph spans about -4.5u..4.5u
  const Color cut = A(kInk, float(c.a) / 255.0f);
  switch (glyph) {
    case GlyphTrophy:
      DrawRing({cx - 2.6f * u, cy - 2.2f * u}, 1.1f * u, 1.8f * u, 90, 270, 12, c);
      DrawRing({cx + 2.6f * u, cy - 2.2f * u}, 1.1f * u, 1.8f * u, -90, 90, 12, c);
      RRect(cx - 2.8f * u, cy - 4.3f * u, 5.6f * u, 5.4f * u, 0.5f, c);
      DrawRectangleRec({cx - 2.8f * u, cy - 4.3f * u, 5.6f * u, 1.8f * u}, c);
      DrawRectangleRec({cx - 0.7f * u, cy + 0.8f * u, 1.4f * u, 2.0f * u}, c);
      RRect(cx - 2.4f * u, cy + 2.7f * u, 4.8f * u, 1.6f * u, 0.4f, c);
      DrawRectangleRec({cx - 1.7f * u, cy - 3.4f * u, 0.9f * u, 2.8f * u}, A(WHITE, 0.45f * float(c.a) / 255.0f));
      break;
    case GlyphSkull:
      DrawCircleV({cx, cy - 0.9f * u}, 3.7f * u, c);
      RRect(cx - 2.2f * u, cy + 1.2f * u, 4.4f * u, 3.0f * u, 0.35f, c);
      DrawCircleV({cx - 1.5f * u, cy - 0.6f * u}, 1.05f * u, cut);
      DrawCircleV({cx + 1.5f * u, cy - 0.6f * u}, 1.05f * u, cut);
      Tri({cx, cy + 0.5f * u}, {cx - 0.6f * u, cy + 1.6f * u}, {cx + 0.6f * u, cy + 1.6f * u}, cut);
      for (int i = -1; i <= 1; ++i) DrawRectangleRec({cx + (float(i) * 1.2f - 0.15f) * u, cy + 2.7f * u, 0.3f * u, 1.5f * u}, cut);
      break;
    case GlyphPerson: Person(cx, cy, u, c); break;
    case GlyphPersonEmpty:
      DrawRing({cx, cy - 2.3f * u}, 1.25f * u, 1.75f * u, 0, 360, 20, c);
      DrawRing({cx, cy + 2.8f * u}, 2.2f * u, 2.75f * u, 180, 360, 20, c);
      DrawRectangleRec({cx - 2.75f * u, cy + 2.8f * u, 0.55f * u, 1.3f * u}, c);
      DrawRectangleRec({cx + 2.2f * u, cy + 2.8f * u, 0.55f * u, 1.3f * u}, c);
      break;
    case GlyphClock:
      DrawRing({cx, cy}, 3.2f * u, 4.2f * u, 0, 360, 28, c);
      Cap({cx, cy}, {cx, cy - 2.1f * u}, 0.85f * u, c);
      Cap({cx, cy}, {cx + 1.5f * u, cy + 0.7f * u}, 0.85f * u, c);
      break;
    case GlyphGas:  // toxic cloud with a small face
      DrawCircleV({cx - 2.3f * u, cy + 0.9f * u}, 2.2f * u, c);
      DrawCircleV({cx + 2.4f * u, cy + 0.9f * u}, 2.2f * u, c);
      DrawCircleV({cx - 0.6f * u, cy - 1.3f * u}, 2.9f * u, c);
      DrawCircleV({cx + 1.7f * u, cy - 0.9f * u}, 2.2f * u, c);
      DrawRectangleRec({cx - 2.3f * u, cy, 4.7f * u, 3.1f * u}, c);
      DrawCircleV({cx - 1.1f * u, cy}, 0.75f * u, cut);
      DrawCircleV({cx + 1.1f * u, cy}, 0.75f * u, cut);
      for (int i = 0; i < 3; ++i) DrawRectangleRec({cx + (float(i) * 0.7f - 0.9f) * u, cy + 1.4f * u, 0.4f * u, 1.0f * u}, cut);
      break;
    case GlyphGift:
      RRect(cx - 3.4f * u, cy - 0.4f * u, 6.8f * u, 4.4f * u, 0.15f, c);
      RRect(cx - 3.9f * u, cy - 2.2f * u, 7.8f * u, 1.9f * u, 0.25f, c);
      DrawRectangleRec({cx - 0.6f * u, cy - 2.2f * u, 1.2f * u, 6.2f * u}, cut);
      DrawRing({cx - 1.2f * u, cy - 3.1f * u}, 0.55f * u, 1.2f * u, 0, 360, 14, c);
      DrawRing({cx + 1.2f * u, cy - 3.1f * u}, 0.55f * u, 1.2f * u, 0, 360, 14, c);
      break;
    case GlyphCheck:
      Cap({cx - 3.1f * u, cy + 0.3f * u}, {cx - 0.9f * u, cy + 2.6f * u}, 1.7f * u, c);
      Cap({cx - 0.9f * u, cy + 2.6f * u}, {cx + 3.3f * u, cy - 2.6f * u}, 1.7f * u, c);
      break;
    case GlyphCross:
      Cap({cx - 2.5f * u, cy - 2.5f * u}, {cx + 2.5f * u, cy + 2.5f * u}, 1.6f * u, c);
      Cap({cx + 2.5f * u, cy - 2.5f * u}, {cx - 2.5f * u, cy + 2.5f * u}, 1.6f * u, c);
      break;
    case GlyphRestart:
      DrawRing({cx, cy}, 2.5f * u, 3.8f * u, -40, 250, 28, c);
      Tri({cx + 0.9f * u, cy - 4.9f * u}, {cx + 0.9f * u, cy - 0.9f * u}, {cx - 2.4f * u, cy - 2.9f * u}, c);
      break;
    case GlyphEye:
      Tri({cx - 4.6f * u, cy}, {cx, cy - 2.9f * u}, {cx, cy + 2.9f * u}, c);
      Tri({cx + 4.6f * u, cy}, {cx, cy + 2.9f * u}, {cx, cy - 2.9f * u}, c);
      DrawCircleV({cx, cy}, 2.5f * u, c);
      DrawCircleV({cx, cy}, 1.7f * u, cut);
      DrawCircleV({cx + 0.5f * u, cy - 0.5f * u}, 0.6f * u, c);
      break;
    case GlyphLock:
      DrawRing({cx, cy - 1.0f * u}, 1.5f * u, 2.5f * u, 180, 360, 18, c);
      DrawRectangleRec({cx - 2.5f * u, cy - 1.1f * u, 1.0f * u, 1.4f * u}, c);
      DrawRectangleRec({cx + 1.5f * u, cy - 1.1f * u, 1.0f * u, 1.4f * u}, c);
      RRect(cx - 3.3f * u, cy, 6.6f * u, 4.2f * u, 0.25f, c);
      DrawCircleV({cx, cy + 2.0f * u}, 0.85f * u, cut);
      break;
    case GlyphGlobe:
      DrawRing({cx, cy}, 3.3f * u, 4.1f * u, 0, 360, 28, c);
      DrawRectangleRec({cx - 3.7f * u, cy - 0.35f * u, 7.4f * u, 0.7f * u}, c);
      DrawRectangleRec({cx - 0.35f * u, cy - 3.7f * u, 0.7f * u, 7.4f * u}, c);
      DrawEllipseLines(int(cx), int(cy), 1.9f * u, 3.7f * u, c);
      break;
    case GlyphRobot:
      DrawRectangleRec({cx - 0.35f * u, cy - 4.4f * u, 0.7f * u, 1.8f * u}, c);
      DrawCircleV({cx, cy - 4.2f * u}, 0.8f * u, c);
      RRect(cx - 3.4f * u, cy - 2.7f * u, 6.8f * u, 6.2f * u, 0.3f, c);
      DrawCircleV({cx - 1.5f * u, cy - 0.3f * u}, 0.9f * u, cut);
      DrawCircleV({cx + 1.5f * u, cy - 0.3f * u}, 0.9f * u, cut);
      DrawRectangleRec({cx - 1.5f * u, cy + 1.7f * u, 3.0f * u, 0.7f * u}, cut);
      break;
    case GlyphFall:  // figure hitting the ground line
      Figure(cx, cy + 1.6f * u, u, c);
      for (int i = -1; i <= 1; i += 2)
        Tri({cx + float(i) * 3.2f * u, cy + 1.8f * u}, {cx + (float(i) * 3.2f - 1.0f) * u, cy - 0.2f * u},
            {cx + (float(i) * 3.2f + 1.0f) * u, cy - 0.2f * u}, c);
      RRect(cx - 4.2f * u, cy + 3.0f * u, 8.4f * u, 1.1f * u, 0.5f, c);
      break;
    case GlyphVoid:  // figure dropping into a hole
      DrawEllipse(int(cx), int(cy + 2.6f * u), 4.4f * u, 1.7f * u, c);
      DrawEllipse(int(cx), int(cy + 2.6f * u), 3.4f * u, 1.1f * u, cut);
      Figure(cx, cy + 2.4f * u, u, c);
      break;
    case GlyphStars: {
      const float t = float(GetTime()) * 4.0f;
      for (int i = 0; i < 3; ++i) {
        const float a = t + kTau * float(i) / 3.0f;
        const float x = cx + std::cos(a) * 3.6f * u, y = cy + std::sin(a) * 1.4f * u;
        DrawPoly({x, y}, 4, 1.8f * u, 0, A(kInk, 0.7f));
        DrawPoly({x, y}, 4, 1.8f * u, 45, A(kInk, 0.7f));
        DrawPoly({x, y}, 4, 1.4f * u, 0, c);
        DrawPoly({x, y}, 4, 1.4f * u, 45, c);
      }
      break;
    }
    case GlyphHeart:
      DrawCircleV({cx - 1.8f * u, cy - 1.0f * u}, 2.1f * u, c);
      DrawCircleV({cx + 1.8f * u, cy - 1.0f * u}, 2.1f * u, c);
      Tri({cx - 3.75f * u, cy - 0.1f * u}, {cx, cy + 4.0f * u}, {cx + 3.75f * u, cy - 0.1f * u}, c);
      break;
    case GlyphMove:
      for (int i = 0; i < 4; ++i) {
        const float a = kTau * 0.25f * float(i), ca = std::cos(a), sa = std::sin(a);
        DrawLineEx({cx, cy}, {cx + ca * 2.7f * u, cy + sa * 2.7f * u}, 1.1f * u, c);
        Tri({cx + ca * 4.7f * u, cy + sa * 4.7f * u}, {cx + ca * 2.6f * u - sa * 1.6f * u, cy + sa * 2.6f * u + ca * 1.6f * u},
            {cx + ca * 2.6f * u + sa * 1.6f * u, cy + sa * 2.6f * u - ca * 1.6f * u}, c);
      }
      break;
    case GlyphJump:
      Figure(cx - 1.4f * u, cy + 2.0f * u, u, c);
      RRect(cx - 4.2f * u, cy + 3.3f * u, 5.6f * u, 1.0f * u, 0.5f, c);
      DrawLineEx({cx + 3.0f * u, cy + 3.8f * u}, {cx + 3.0f * u, cy - 1.8f * u}, 1.2f * u, c);
      Tri({cx + 3.0f * u, cy - 4.6f * u}, {cx + 1.2f * u, cy - 1.8f * u}, {cx + 4.8f * u, cy - 1.8f * u}, c);
      break;
    case GlyphSprint:
      for (int i = 0; i < 3; ++i) {
        const float x = cx + (float(i) * 2.6f - 3.8f) * u;
        Cap({x, cy - 2.6f * u}, {x + 2.2f * u, cy}, 1.15f * u, c);
        Cap({x + 2.2f * u, cy}, {x, cy + 2.6f * u}, 1.15f * u, c);
      }
      break;
    case GlyphThrow:  // an arc with an arrow head
      DrawRing({cx - 0.8f * u, cy + 2.2f * u}, 3.3f * u, 4.5f * u, 185, 325, 20, c);
      Tri({cx + 4.6f * u, cy + 2.6f * u}, {cx + 0.9f * u, cy + 1.2f * u}, {cx + 4.1f * u, cy - 1.6f * u}, c);
      break;
    case GlyphPlus:
      DrawRectangleRec({cx - 0.9f * u, cy - 3.2f * u, 1.8f * u, 6.4f * u}, c);
      DrawRectangleRec({cx - 3.2f * u, cy - 0.9f * u, 2.3f * u, 1.8f * u}, c);
      DrawRectangleRec({cx + 0.9f * u, cy - 0.9f * u, 2.3f * u, 1.8f * u}, c);
      break;
    case GlyphMinus: DrawRectangleRec({cx - 3.2f * u, cy - 0.9f * u, 6.4f * u, 1.8f * u}, c); break;
    case GlyphNoSignal:
      for (int i = 0; i < 3; ++i) {
        const float h = (2.2f + 2.4f * float(i)) * u;
        DrawRectangleRec({cx + (float(i) * 2.7f - 3.8f) * u, cy + 3.6f * u - h, 1.8f * u, h}, A(c, 0.6f));
      }
      Cap({cx - 3.8f * u, cy - 3.8f * u}, {cx + 3.8f * u, cy + 3.8f * u}, 1.1f * u, c);
      break;
    case GlyphSlots:
      for (int i = 0; i < 3; ++i) {
        const float x = cx + (float(i) - 1.0f) * 3.1f * u;
        RRect(x - 1.35f * u, cy - 1.35f * u - (i == 1 ? 0.9f * u : 0), 2.7f * u, 2.7f * u, 0.25f, A(c, i == 1 ? 1.0f : 0.55f));
      }
      break;
    case GlyphUp:
      Tri({cx, cy - 4.4f * u}, {cx - 3.9f * u, cy + 0.2f * u}, {cx + 3.9f * u, cy + 0.2f * u}, c);
      DrawRectangleRec({cx - 1.6f * u, cy + 0.2f * u, 3.2f * u, 3.8f * u}, c);
      break;
    default: break;
  }
}

void DrawIconCode(int code, float cx, float cy, float size, Color glyphColor, float alpha) {
  if (code >= kGlyphBase) DrawGlyph(code - kGlyphBase, cx, cy, size, A(glyphColor, alpha));
  else if (code > 0) DrawItemIcon(code, cx, cy, size);
}

float KeyWidth(const char* label, float h) {
  const float w = float(FMeasure(label, h * 0.5f)) + h * 0.55f;
  return w < h ? h : w;
}

void DrawKey(float cx, float cy, float h, const char* label, float press, bool lit, float alpha) {
  const float w = KeyWidth(label, h), x = cx - w * 0.5f, depth = h * 0.16f;
  const float y = cy - h * 0.5f + press * depth;
  const Color face = lit ? Color{255, 214, 74, 255} : Color{238, 240, 250, 255};
  const Color side = lit ? Color{176, 120, 14, 255} : Color{134, 140, 172, 255};
  if (lit) RRect(x - h * 0.13f, cy - h * 0.63f, w + h * 0.26f, h * 1.42f, 0.35f, A(Color{255, 214, 74, 255}, 0.30f * alpha));
  RRect(x, cy - h * 0.5f + depth, w, h, 0.28f, A(side, alpha));
  RRect(x, y, w, h * 0.97f, 0.28f, A(face, alpha));
  const float fs = h * 0.5f;
  FText(label, cx - float(FMeasure(label, fs)) * 0.5f, y + (h - fs) * 0.46f, fs, A(Color{36, 32, 60, 255}, alpha));
}

void DrawWasd(float cx, float cy, float h, unsigned mask, float press, float alpha) {
  const float g = h * 1.16f;
  const float up = cy - g * 0.5f, dn = cy + g * 0.5f + h * 0.06f;
  auto key = [&](float x, float y, const char* l, unsigned bit) {
    const bool on = (mask & bit) != 0;
    DrawKey(x, y, h, l, on ? press : 0.0f, on, on || !mask ? alpha : alpha * 0.5f);
  };
  key(cx, up, gAzerty ? "Z" : "W", 1);
  key(cx - g, dn, gAzerty ? "Q" : "A", 2);
  key(cx, dn, "S", 4);
  key(cx + g, dn, "D", 8);
}

void DrawMouse(float cx, float cy, float h, int button, float press, float alpha) {
  const float w = h * 0.66f, x = cx - w * 0.5f, y = cy - h * 0.5f, r = w * 0.5f;
  const Color body{238, 240, 250, 255}, hot{255, 176, 24, 255}, line = A(kInk, alpha);
  const float midY = y + h * 0.46f;
  RRect(x - h * 0.045f, y - h * 0.045f, w + h * 0.09f, h * 1.09f, 1.0f, line);
  RRect(x, y, w, h, 1.0f, A(body, alpha));
  if (button == MouseLeft || button == MouseRight) {  // the button to press: coloured, dips while pressed
    const bool right = button == MouseRight;
    const float dip = press * h * 0.03f;
    const Color c = A(press > 0.5f ? Color{255, 140, 0, 255} : hot, alpha);
    DrawRing({cx, y + r + dip}, 0, r * 0.98f, right ? 270.0f : 180.0f, right ? 360.0f : 270.0f, 14, c);
    if (midY > y + r) DrawRectangleRec({right ? cx : x + r * 0.02f, y + r + dip, r * 0.98f, midY - y - r - dip}, c);
  }
  const float lw = h * 0.035f;
  DrawRectangleRec({cx - lw * 0.5f, y + h * 0.02f, lw, midY - y - h * 0.02f}, line);
  DrawRectangleRec({x, midY, w, lw}, line);
  const bool wheel = button == MouseWheel;
  RRect(cx - h * 0.06f, y + h * 0.13f + (wheel ? (press - 0.5f) * h * 0.08f : 0), h * 0.12f, h * 0.2f, 0.9f,
        wheel ? A(hot, alpha) : A(Color{96, 100, 134, 255}, alpha));
  if ((button == MouseLeft || button == MouseRight) && press > 0.5f) {  // click sparks
    const float side = button == MouseLeft ? -1.0f : 1.0f, bx = cx + side * w * 0.36f;
    for (int i = 0; i < 3; ++i) {
      const float a = -kTau * 0.25f + side * (0.15f + 0.45f * float(i));
      const float dx = std::cos(a) * h, dy = std::sin(a) * h;
      Cap({bx + dx * 0.2f, y + h * 0.1f + dy * 0.2f}, {bx + dx * 0.32f, y + h * 0.1f + dy * 0.32f}, h * 0.045f, A(hot, alpha));
    }
  }
}

}  // namespace bf::ui

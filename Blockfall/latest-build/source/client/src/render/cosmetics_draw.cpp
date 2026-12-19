// Shop cosmetics art. Every model is built from boxes (the game's chunky look), with simple time-based
// animation for the Epic / Legendary items. See cosmetics_draw.h for the frames.
#include "cosmetics_draw.h"

#include <cmath>

#include "rlgl.h"

namespace bf::gfx {
namespace {

constexpr float kPi = 3.14159265358979f;

float Clamp01(float v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
unsigned char B(float v) { return (unsigned char)(v < 0 ? 0 : (v > 255 ? 255 : v)); }
Color Mix(Color a, Color b, float t) {
  t = Clamp01(t);
  return Color{B(a.r + (b.r - a.r) * t), B(a.g + (b.g - a.g) * t), B(a.b + (b.b - a.b) * t), 255};
}
Color Scale(Color c, float k) { return Color{B(c.r * k), B(c.g * k), B(c.b * k), c.a}; }
void Box(float x, float y, float z, float w, float h, float d, Color c) { DrawCube({x, y, z}, w, h, d, c); }
void BoxW(float x, float y, float z, float w, float h, float d, Color c) {
  DrawCube({x, y, z}, w, h, d, c);
  DrawCubeWires({x, y, z}, w + 0.005f, h + 0.005f, d + 0.005f, Color{20, 20, 28, 255});
}
// a ring of n small cubes (radius r) in the XZ plane at height y
void Ring(float y, float r, float size, int n, Color c, float spin = 0) {
  for (int i = 0; i < n; ++i) {
    float a = spin + float(i) * 2.0f * kPi / float(n);
    Box(std::cos(a) * r, y, std::sin(a) * r, size, size * 0.6f, size, c);
  }
}
float Pulse(float t, float speed, float ph = 0) { return 0.5f + 0.5f * std::sin(t * speed + ph); }
// stable pseudo random 0..1 from an integer
float Hash(int n) {
  unsigned x = unsigned(n) * 2654435761u;
  x ^= x >> 13;
  x *= 1274126177u;
  return float(x & 0xFFFF) / 65535.0f;
}

int g_itemSkin = 0;
float g_itemT = 0;

}  // namespace

Color Hue(float h, float s, float v) {
  h -= std::floor(h);
  float r = std::fabs(h * 6 - 3) - 1, g = 2 - std::fabs(h * 6 - 2), b = 2 - std::fabs(h * 6 - 4);
  r = Clamp01(r); g = Clamp01(g); b = Clamp01(b);
  return Color{B(((r - 1) * s + 1) * v * 255), B(((g - 1) * s + 1) * v * 255), B(((b - 1) * s + 1) * v * 255), 255};
}

// ------------------------------------------------------------------ outfits
bool OutfitColors(int id, float t, Outfit& o) {
  switch (id) {
    case 1: o = {{70, 150, 235, 255}, {240, 245, 250, 255}, {236, 238, 242, 255}, {60, 90, 160, 255}}; return true;
    case 2: o = {{70, 130, 60, 255}, {150, 110, 60, 255}, {110, 82, 52, 255}, {70, 50, 34, 255}}; return true;
    case 3: o = {{240, 130, 50, 255}, {130, 70, 170, 255}, {90, 60, 130, 255}, {240, 240, 240, 255}}; return true;
    case 4: o = {{240, 244, 250, 255}, {120, 190, 240, 255}, {200, 225, 245, 255}, {120, 190, 240, 255}}; return true;
    case 5: o = {{28, 32, 60, 255}, {20, 20, 26, 255}, {22, 24, 36, 255}, {12, 12, 16, 255}}; return true;
    case 6: o = {{150, 158, 170, 255}, {90, 96, 108, 255}, {110, 116, 128, 255}, {70, 74, 84, 255}}; return true;
    case 7: o = {{26, 26, 32, 255}, {200, 36, 40, 255}, {30, 30, 36, 255}, {20, 20, 24, 255}}; return true;
    case 8: o = {{238, 238, 242, 255}, {240, 130, 40, 255}, {226, 228, 232, 255}, {130, 134, 144, 255}}; return true;
    case 9: o = {{190, 196, 208, 255}, {50, 90, 190, 255}, {160, 166, 178, 255}, {110, 114, 124, 255}}; return true;
    case 10: o = {{180, 30, 40, 255}, {226, 182, 60, 255}, {50, 40, 36, 255}, {30, 24, 20, 255}}; return true;
    case 11: {  // lava golem: dark rock, the magma glow breathes
      Color glow = Mix(Color{255, 90, 20, 255}, Color{255, 210, 60, 255}, Pulse(t, 3.0f));
      o = {{58, 44, 40, 255}, glow, {48, 36, 34, 255}, {34, 26, 24, 255}};
      return true;
    }
    case 12: {  // neon: black suit, lines alternate cyan / pink
      Color line = Mix(Color{40, 240, 255, 255}, Color{255, 60, 200, 255}, Pulse(t, 2.0f));
      o = {{18, 18, 26, 255}, line, {16, 16, 22, 255}, Scale(line, 0.8f)};
      return true;
    }
    case 13: o = {Hue(t * 0.25f), Hue(t * 0.25f + 0.5f), Hue(t * 0.25f + 0.33f, 0.7f, 0.9f), Hue(t * 0.25f + 0.66f)}; return true;
    case 14: o = {{40, 22, 90, 255}, {120, 80, 230, 255}, {28, 16, 66, 255}, {20, 12, 50, 255}}; return true;
    case 15: {  // storm: blue body that flickers brighter with each bolt
      float flick = Hash(int(t * 12.0f)) > 0.8f ? 1.0f : 0.0f;
      Color body = Mix(Color{40, 90, 200, 255}, Color{150, 210, 255, 255}, 0.15f + 0.5f * flick);
      o = {body, {220, 240, 255, 255}, {30, 60, 150, 255}, {20, 40, 110, 255}};
      return true;
    }
    default: return false;
  }
}

void DrawOutfitDetails(int id, float t, float torsoW) {
  const float fz = -0.156f, bz = 0.156f;   // torso front / back faces
  const float hw = torsoW * 0.5f;
  switch (id) {
    case 1: Box(0, 1.10f, fz, torsoW * 0.7f, 0.05f, 0.01f, Color{240, 245, 250, 255}); break;
    case 2:  // pockets + strap
      Box(-hw * 0.5f, 1.15f, fz, 0.12f, 0.10f, 0.01f, Color{110, 82, 52, 255});
      Box(hw * 0.5f, 1.15f, fz, 0.12f, 0.10f, 0.01f, Color{110, 82, 52, 255});
      break;
    case 3:  // hoodie fade: purple lower half + pocket
      Box(0, 0.90f, 0, torsoW + 0.005f, 0.30f, 0.305f, Color{150, 80, 170, 255});
      Box(0, 0.93f, fz - 0.002f, torsoW * 0.6f, 0.12f, 0.01f, Color{240, 150, 70, 255});
      break;
    case 4:  // frosty trim
      Box(0, 1.37f, 0, torsoW + 0.01f, 0.05f, 0.31f, Color{120, 190, 240, 255});
      Box(0, 0.80f, 0, torsoW + 0.01f, 0.05f, 0.31f, Color{120, 190, 240, 255});
      break;
    case 5: Box(0, 1.25f, fz, 0.06f, 0.20f, 0.01f, Color{60, 70, 120, 255}); break;  // zip
    case 6:  // robot: chest plate, light, rivets
      BoxW(0, 1.12f, fz, torsoW * 0.72f, 0.36f, 0.02f, Color{120, 126, 138, 255});
      Box(0, 1.17f, fz - 0.015f, 0.10f, 0.10f, 0.01f, Color{90, 230, 255, 255});
      for (int i = 0; i < 4; ++i)
        Box((i % 2 ? 1 : -1) * torsoW * 0.30f, (i < 2 ? 1.27f : 0.97f), fz - 0.015f, 0.03f, 0.03f, 0.01f, Color{70, 74, 84, 255});
      Box(0, 1.12f, bz, torsoW * 0.6f, 0.30f, 0.02f, Color{90, 96, 108, 255});  // back vent
      break;
    case 7:  // ninja: red sash across + knot
      rlPushMatrix();
      rlTranslatef(0, 1.10f, 0);
      rlRotatef(35, 0, 0, 1);
      Box(0, 0, 0, torsoW * 1.25f, 0.06f, 0.315f, Color{200, 36, 40, 255});
      rlPopMatrix();
      Box(hw * 0.6f, 0.80f, fz, 0.08f, 0.14f, 0.02f, Color{200, 36, 40, 255});
      break;
    case 8:  // astronaut: control panel + buttons, collar ring
      BoxW(0, 1.13f, fz, 0.24f, 0.16f, 0.03f, Color{240, 130, 40, 255});
      Box(-0.06f, 1.15f, fz - 0.02f, 0.04f, 0.04f, 0.01f, Color{230, 40, 40, 255});
      Box(0.0f, 1.15f, fz - 0.02f, 0.04f, 0.04f, 0.01f, Color{60, 200, 90, 255});
      Box(0.06f, 1.15f, fz - 0.02f, 0.04f, 0.04f, 0.01f, Color{60, 140, 240, 255});
      Box(0, 1.38f, 0, torsoW * 0.7f, 0.05f, 0.33f, Color{180, 184, 194, 255});
      Box(0, 1.10f, bz + 0.05f, torsoW * 0.7f, 0.42f, 0.10f, Color{220, 222, 228, 255});  // life support pack
      break;
    case 9:  // knight: tabard with a cross, plate lines
      Box(0, 1.00f, fz - 0.004f, torsoW * 0.55f, 0.56f, 0.01f, Color{50, 90, 190, 255});
      Box(0, 1.08f, fz - 0.01f, 0.05f, 0.22f, 0.01f, Color{240, 210, 90, 255});
      Box(0, 1.12f, fz - 0.01f, 0.16f, 0.05f, 0.01f, Color{240, 210, 90, 255});
      for (int i = 0; i < 2; ++i) Box((i ? 1 : -1) * (hw + 0.02f), 1.33f, 0, 0.16f, 0.10f, 0.34f, Color{170, 176, 190, 255});  // pauldrons
      break;
    case 10:  // pirate coat: gold buttons, coat tails, lapels
      for (int i = 0; i < 3; ++i) Box(0.07f, 1.25f - i * 0.13f, fz - 0.005f, 0.04f, 0.04f, 0.01f, Color{240, 200, 70, 255});
      Box(-0.08f, 1.25f, fz - 0.003f, 0.06f, 0.24f, 0.01f, Color{140, 20, 28, 255});
      Box(0, 0.62f, bz - 0.02f, torsoW * 0.9f, 0.30f, 0.04f, Color{170, 28, 36, 255});  // coat tail at the back
      break;
    case 11: {  // lava cracks glowing (front and back)
      Color glow = Mix(Color{255, 90, 20, 255}, Color{255, 220, 80, 255}, Pulse(t, 3.0f));
      const float cr[5][4] = {{-0.10f, 1.25f, 0.18f, 35}, {0.08f, 1.05f, 0.22f, -50}, {-0.05f, 0.88f, 0.16f, 20},
                              {0.12f, 1.30f, 0.10f, 80}, {-0.14f, 1.02f, 0.12f, -70}};
      for (int side = 0; side < 2; ++side)
        for (const auto& c : cr) {
          rlPushMatrix();
          rlTranslatef(c[0] * (side ? -1 : 1), c[1], side ? bz : fz);
          rlRotatef(c[3], 0, 0, 1);
          Box(0, 0, 0, c[2], 0.025f, 0.012f, glow);
          rlPopMatrix();
        }
      for (int i = 0; i < 2; ++i) Box((i ? 0.14f : -0.14f), 0.45f, -0.13f, 0.03f, 0.18f, 0.01f, glow);  // legs
      break;
    }
    case 12: {  // neon lines: a V on the chest + side stripes, travelling brightness
      for (int i = 0; i < 6; ++i) {
        float k = Pulse(t, 6.0f, -float(i) * 0.7f);
        Color c = Mix(Color{30, 120, 140, 255}, Color{90, 250, 255, 255}, k);
        Box(-0.03f - i * 0.035f, 1.36f - i * 0.06f, fz - 0.003f, 0.04f, 0.04f, 0.01f, c);
        Box(0.03f + i * 0.035f, 1.36f - i * 0.06f, fz - 0.003f, 0.04f, 0.04f, 0.01f, c);
      }
      Color pink = Mix(Color{120, 20, 90, 255}, Color{255, 70, 210, 255}, Pulse(t, 4.0f));
      Box(-hw - 0.003f, 1.07f, 0, 0.01f, 0.6f, 0.04f, pink);
      Box(hw + 0.003f, 1.07f, 0, 0.01f, 0.6f, 0.04f, pink);
      Box(-0.14f, 0.40f, -0.13f, 0.02f, 0.5f, 0.01f, pink);
      Box(0.14f, 0.40f, -0.13f, 0.02f, 0.5f, 0.01f, pink);
      break;
    }
    case 13:  // rainbow stripes that scroll down
      for (int k = 0; k < 5; ++k) {
        float y = 0.80f + std::fmod(float(k) * 0.13f + t * 0.25f, 0.65f);
        Box(0, y, 0, torsoW + 0.008f, 0.05f, 0.31f, Hue(t * 0.4f + k * 0.2f));
      }
      break;
    case 14:  // galaxy: twinkling stars + a nebula band
      Box(0, 1.12f, fz - 0.002f, torsoW * 0.9f, 0.12f, 0.01f, Color{110, 60, 190, 255});
      for (int i = 0; i < 14; ++i) {
        float tw = Pulse(t, 3.0f + Hash(i) * 4.0f, Hash(i + 50) * 6.0f);
        Color c = Mix(Color{90, 70, 160, 255}, Color{255, 255, 255, 255}, tw);
        float x = (Hash(i + 10) - 0.5f) * torsoW * 0.9f, y = 0.80f + Hash(i + 20) * 0.58f;
        Box(x, y, (i % 2) ? fz - 0.003f : bz + 0.003f, 0.03f, 0.03f, 0.01f, c);
      }
      for (int i = 0; i < 6; ++i) {
        float tw = Pulse(t, 5.0f, float(i));
        Box((i % 2 ? 0.14f : -0.14f), 0.15f + Hash(i + 70) * 0.5f, -0.13f, 0.025f, 0.025f, 0.01f,
            Mix(Color{90, 70, 160, 255}, WHITE, tw));
      }
      break;
    case 15: {  // storm: zig-zag bolts that jump to a new shape several times a second
      int seg = int(t * 9.0f);
      Color bolt = Color{230, 245, 255, 255};
      for (int side = 0; side < 2; ++side) {
        float x = (Hash(seg * 7 + side) - 0.5f) * torsoW * 0.6f, y = 1.36f;
        for (int k = 0; k < 4; ++k) {
          float nx = x + (Hash(seg * 13 + k + side * 5) - 0.5f) * 0.16f, ny = y - 0.15f;
          float mx = (x + nx) * 0.5f, my = (y + ny) * 0.5f;
          float ang = std::atan2(ny - y, nx - x) * 57.2958f;
          rlPushMatrix();
          rlTranslatef(mx, my, side ? bz + 0.004f : fz - 0.004f);
          rlRotatef(ang, 0, 0, 1);
          Box(0, 0, 0, std::hypot(nx - x, ny - y), 0.025f, 0.01f, bolt);
          rlPopMatrix();
          x = nx; y = ny;
        }
      }
      break;
    }
    default: break;
  }
}

// ------------------------------------------------------------------ hats (head frame; head top at y 0.40)
bool CosHatCoversTop(int id) { return id != 0 && id != 9; }

void DrawCosHat(int id, float t, float moving, Color team) {
  (void)team;
  switch (id) {
    case 1: {  // beanie: knitted ribs + bobble
      Color knit{60, 120, 200, 255};
      Box(0, 0.45f, 0, 0.49f, 0.16f, 0.49f, knit);
      for (int i = 0; i < 5; ++i) Box(-0.2f + i * 0.1f, 0.45f, -0.247f, 0.03f, 0.15f, 0.01f, Scale(knit, 0.8f));
      Box(0, 0.37f, 0, 0.50f, 0.06f, 0.50f, Color{235, 235, 240, 255});
      Box(0, 0.57f, 0, 0.13f, 0.11f, 0.13f, Color{235, 235, 240, 255});
      break;
    }
    case 2: {  // party cone with stripes and a pompom
      const Color cs[4] = {{255, 90, 160, 255}, {80, 200, 240, 255}, {255, 210, 60, 255}, {120, 230, 120, 255}};
      for (int i = 0; i < 4; ++i) { float w = 0.34f - i * 0.075f; Box(0, 0.45f + i * 0.09f, 0, w, 0.09f, w, cs[i]); }
      Box(0, 0.83f, 0, 0.08f, 0.08f, 0.08f, WHITE);
      break;
    }
    case 3:  // chef: band + puffy top
      Box(0, 0.44f, 0, 0.47f, 0.10f, 0.47f, Color{245, 245, 245, 255});
      Box(0, 0.62f, 0, 0.52f, 0.26f, 0.52f, Color{250, 250, 250, 255});
      Box(0, 0.78f, 0, 0.42f, 0.08f, 0.42f, Color{238, 238, 238, 255});
      DrawCubeWires({0, 0.62f, 0}, 0.525f, 0.265f, 0.525f, Color{200, 200, 205, 255});
      break;
    case 4:  // top hat
      Box(0, 0.41f, 0, 0.64f, 0.04f, 0.64f, Color{24, 24, 30, 255});
      BoxW(0, 0.61f, 0, 0.40f, 0.38f, 0.40f, Color{24, 24, 30, 255});
      Box(0, 0.47f, 0, 0.41f, 0.07f, 0.41f, Color{190, 30, 44, 255});
      break;
    case 5: {  // pirate tricorn: three upturned sides + skull badge
      Color felt{30, 28, 34, 255};
      Box(0, 0.44f, 0, 0.50f, 0.12f, 0.50f, felt);
      Box(0, 0.53f, -0.27f, 0.62f, 0.14f, 0.05f, felt);
      rlPushMatrix(); rlRotatef(60, 0, 1, 0); Box(0, 0.53f, 0.27f, 0.62f, 0.14f, 0.05f, felt); rlPopMatrix();
      rlPushMatrix(); rlRotatef(-60, 0, 1, 0); Box(0, 0.53f, 0.27f, 0.62f, 0.14f, 0.05f, felt); rlPopMatrix();
      Box(0, 0.53f, -0.30f, 0.10f, 0.09f, 0.01f, Color{240, 240, 240, 255});
      Box(-0.02f, 0.54f, -0.306f, 0.025f, 0.025f, 0.01f, felt);
      Box(0.02f, 0.54f, -0.306f, 0.025f, 0.025f, 0.01f, felt);
      Box(0, 0.60f, 0, 0.52f, 0.02f, 0.52f, Color{220, 180, 60, 255});  // gold trim
      break;
    }
    case 6: {  // viking helm
      Color steel{176, 182, 194, 255}, horn{240, 232, 210, 255};
      BoxW(0, 0.46f, 0, 0.50f, 0.18f, 0.50f, steel);
      Box(0, 0.40f, -0.255f, 0.08f, 0.22f, 0.02f, steel);  // nose guard
      for (int s = -1; s <= 1; s += 2) {
        Box(s * 0.30f, 0.50f, 0, 0.12f, 0.09f, 0.09f, horn);
        Box(s * 0.38f, 0.60f, 0, 0.08f, 0.13f, 0.08f, horn);
        Box(s * 0.40f, 0.72f, 0, 0.06f, 0.10f, 0.06f, Scale(horn, 0.9f));
      }
      break;
    }
    case 7: {  // propeller cap: four colour panels, the propeller spins (faster when moving)
      const Color cs[4] = {{230, 60, 60, 255}, {250, 210, 50, 255}, {60, 140, 230, 255}, {80, 200, 100, 255}};
      for (int i = 0; i < 4; ++i)
        Box((i % 2 ? 0.12f : -0.12f), 0.44f, (i < 2 ? 0.12f : -0.12f), 0.245f, 0.12f, 0.245f, cs[i]);
      Box(0, 0.39f, -0.32f, 0.40f, 0.03f, 0.20f, cs[2]);  // brim
      Box(0, 0.55f, 0, 0.04f, 0.10f, 0.04f, Color{60, 60, 70, 255});
      rlPushMatrix();
      rlTranslatef(0, 0.61f, 0);
      rlRotatef(t * (360.0f + 900.0f * moving), 0, 1, 0);
      Box(0, 0, 0, 0.62f, 0.02f, 0.08f, Color{240, 80, 80, 255});
      Box(0, 0, 0, 0.08f, 0.02f, 0.62f, Color{80, 160, 240, 255});
      rlPopMatrix();
      break;
    }
    case 8: {  // wizard: tapering purple cone with a bent tip, twinkling gold stars
      Color robe{90, 50, 170, 255};
      Box(0, 0.42f, 0, 0.66f, 0.05f, 0.66f, robe);
      for (int i = 0; i < 5; ++i) {
        float w = 0.44f - i * 0.075f;
        float lean = i >= 3 ? (i - 2) * 0.06f : 0.0f;
        Box(0, 0.50f + i * 0.10f, lean, w, 0.11f, w, Scale(robe, 1.0f - i * 0.04f));
      }
      Box(0, 0.95f, 0.22f, 0.07f, 0.07f, 0.12f, robe);
      for (int i = 0; i < 4; ++i) {
        Color star = Mix(Color{150, 120, 40, 255}, Color{255, 240, 120, 255}, Pulse(t, 4.0f, i * 1.7f));
        float a = i * 1.57f + 0.4f;
        Box(std::cos(a) * 0.19f, 0.55f + (i % 2) * 0.12f, std::sin(a) * 0.19f, 0.06f, 0.06f, 0.06f, star);
      }
      break;
    }
    case 9: {  // halo: floating gold ring, bobbing, with a soft glow
      float y = 0.66f + 0.04f * std::sin(t * 2.2f);
      Color gold = Mix(Color{240, 190, 60, 255}, Color{255, 245, 170, 255}, Pulse(t, 3.0f));
      Ring(y, 0.24f, 0.08f, 14, gold, t * 0.6f);
      DrawCylinder({0, y - 0.01f, 0}, 0.30f, 0.30f, 0.02f, 16, Color{255, 240, 150, 50});
      break;
    }
    case 10: {  // royal crown: gold band, five points with gems that glint in turn
      Color gold{232, 186, 52, 255};
      BoxW(0, 0.46f, 0, 0.50f, 0.12f, 0.50f, gold);
      for (int i = 0; i < 8; ++i) {
        float a = i * kPi / 4.0f;
        Box(std::cos(a) * 0.22f, 0.56f + (i % 2) * 0.04f, std::sin(a) * 0.22f, 0.08f, 0.10f + (i % 2) * 0.06f, 0.08f, gold);
      }
      const Color gems[3] = {{220, 30, 60, 255}, {40, 120, 240, 255}, {40, 200, 120, 255}};
      for (int i = 0; i < 3; ++i) {
        float glint = std::pow(Pulse(t, 2.5f, i * 2.1f), 6.0f);
        Box(-0.14f + i * 0.14f, 0.46f, -0.253f, 0.07f, 0.06f, 0.01f, Mix(gems[i], WHITE, glint));
      }
      Box(0, 0.66f, 0, 0.10f, 0.10f, 0.10f, Mix(Color{220, 30, 60, 255}, WHITE, std::pow(Pulse(t, 1.7f), 8.0f)));
      break;
    }
    default: break;
  }
}

// ------------------------------------------------------------------ face accessories (head frame)
void DrawCosFace(int id, float t) {
  const float fz = -0.235f;
  switch (id) {
    case 1:  // shades
      Box(0, 0.225f, fz - 0.01f, 0.46f, 0.03f, 0.02f, Color{20, 20, 24, 255});
      Box(-0.10f, 0.215f, fz - 0.015f, 0.15f, 0.10f, 0.02f, Color{20, 20, 26, 255});
      Box(0.10f, 0.215f, fz - 0.015f, 0.15f, 0.10f, 0.02f, Color{20, 20, 26, 255});
      Box(-0.13f, 0.24f, fz - 0.027f, 0.04f, 0.02f, 0.005f, Color{240, 240, 255, 255});
      Box(0.07f, 0.24f, fz - 0.027f, 0.04f, 0.02f, 0.005f, Color{240, 240, 255, 255});
      break;
    case 2:  // scarf around the neck + a tail
      for (int i = 0; i < 3; ++i)
        Box(0, -0.02f + i * 0.045f, 0, 0.50f, 0.045f, 0.36f, i % 2 ? Color{245, 245, 245, 255} : Color{210, 40, 50, 255});
      Box(0.12f, -0.16f, -0.19f, 0.10f, 0.22f, 0.04f, Color{210, 40, 50, 255});
      Box(0.12f, -0.22f, -0.195f, 0.10f, 0.04f, 0.04f, Color{245, 245, 245, 255});
      break;
    case 3:  // ninja mask: covers the lower face, knot at the back
      Box(0, 0.10f, 0, 0.47f, 0.17f, 0.47f, Color{26, 26, 32, 255});
      Box(0, 0.12f, 0.25f, 0.08f, 0.08f, 0.06f, Color{26, 26, 32, 255});
      Box(0.05f, 0.04f, 0.28f, 0.05f, 0.16f, 0.03f, Color{26, 26, 32, 255});
      break;
    case 4: {  // cyber visor: translucent bar, a bright scan line sweeps across
      Box(0, 0.225f, fz - 0.01f, 0.48f, 0.11f, 0.03f, Color{40, 200, 255, 120});
      float x = std::sin(t * 2.6f) * 0.20f;
      Box(x, 0.225f, fz - 0.03f, 0.06f, 0.10f, 0.01f, Color{220, 255, 255, 255});
      Box(-0.25f, 0.225f, 0, 0.03f, 0.06f, 0.30f, Color{70, 80, 100, 255});
      Box(0.25f, 0.225f, 0, 0.03f, 0.06f, 0.30f, Color{70, 80, 100, 255});
      break;
    }
    default: break;
  }
}

// ------------------------------------------------------------------ back accessories (body frame, back = +Z)
void DrawCosBack(int id, float t, float moving, float torsoW) {
  const float bz = 0.16f;
  switch (id) {
    case 1:  // adventure pack with a bedroll
      BoxW(0, 1.05f, bz + 0.10f, torsoW * 0.75f, 0.46f, 0.20f, Color{150, 100, 50, 255});
      Box(0, 0.98f, bz + 0.205f, torsoW * 0.5f, 0.16f, 0.02f, Color{120, 78, 40, 255});
      Box(0, 1.34f, bz + 0.10f, torsoW * 0.9f, 0.12f, 0.12f, Color{70, 130, 90, 255});
      break;
    case 2: {  // hero cape: hangs from the shoulders in 5 segments, waves more when moving
      Color red{200, 30, 40, 255};
      rlPushMatrix();
      rlTranslatef(0, 1.38f, bz + 0.02f);
      float lift = 15.0f + 40.0f * moving;
      for (int i = 0; i < 5; ++i) {
        float wave = std::sin(t * (4.0f + 5.0f * moving) - i * 0.8f) * (6.0f + 10.0f * moving);
        rlRotatef((i == 0 ? lift : 0.0f) + wave * 0.5f, 1, 0, 0);
        Box(0, -0.065f, 0, torsoW + 0.06f - i * 0.01f, 0.13f, 0.02f, i % 2 ? Scale(red, 0.9f) : red);
        rlTranslatef(0, -0.13f, 0);
      }
      rlPopMatrix();
      Box(0, 1.37f, bz - 0.01f, torsoW + 0.02f, 0.05f, 0.04f, Color{230, 190, 60, 255});  // clasp bar
      break;
    }
    case 3: {  // jetpack: two tanks, nozzles, flickering flames
      for (int s = -1; s <= 1; s += 2) {
        BoxW(s * 0.11f, 1.08f, bz + 0.10f, 0.15f, 0.42f, 0.16f, Color{190, 196, 210, 255});
        Box(s * 0.11f, 1.31f, bz + 0.10f, 0.11f, 0.05f, 0.12f, Color{220, 60, 50, 255});
        Box(s * 0.11f, 0.84f, bz + 0.10f, 0.10f, 0.06f, 0.10f, Color{70, 70, 80, 255});
        float f = 0.6f + 0.4f * Hash(int(t * 30.0f) + s * 7) + 0.4f * moving;
        Box(s * 0.11f, 0.76f - 0.06f * f, bz + 0.10f, 0.08f, 0.12f * f, 0.08f, Color{255, 180, 40, 255});
        Box(s * 0.11f, 0.70f - 0.12f * f, bz + 0.10f, 0.05f, 0.12f * f, 0.05f, Color{255, 90, 30, 255});
      }
      Box(0, 1.10f, bz + 0.03f, 0.10f, 0.20f, 0.04f, Color{80, 84, 96, 255});
      break;
    }
    case 4: {  // angel wings: three feather rows per wing, slow flap (faster in the air / moving)
      float flap = std::sin(t * (2.2f + 2.0f * moving)) * (18.0f + 12.0f * moving);
      for (int s = -1; s <= 1; s += 2) {
        rlPushMatrix();
        rlTranslatef(s * 0.10f, 1.25f, bz + 0.05f);
        rlRotatef(s * (25.0f + flap), 0, 1, 0);
        rlRotatef(s * -15.0f, 0, 0, 1);
        for (int r = 0; r < 3; ++r) {
          float len = 0.62f - r * 0.12f;
          Box(s * len * 0.5f, -r * 0.11f, 0, len, 0.10f, 0.04f, r == 0 ? Color{255, 255, 255, 255} : Color{236, 240, 248, 255});
        }
        Box(s * 0.62f, 0.05f, 0, 0.12f, 0.10f, 0.04f, Color{255, 236, 170, 255});  // golden tip
        rlPopMatrix();
      }
      break;
    }
    case 5: {  // pet orb: glowing buddy with eyes circling the shoulders
      float a = t * 1.6f;
      float x = std::cos(a) * 0.75f, z = std::sin(a) * 0.75f, y = 1.75f + 0.08f * std::sin(t * 3.0f);
      Color core = Mix(Color{120, 220, 255, 255}, Color{200, 140, 255, 255}, Pulse(t, 1.3f));
      DrawSphereEx({x, y, z}, 0.15f, 8, 8, core);
      DrawSphereEx({x, y, z}, 0.22f, 8, 8, Color{core.r, core.g, core.b, 60});
      rlPushMatrix();
      rlTranslatef(x, y, z);
      rlRotatef(-a * 57.2958f - 90.0f, 0, 1, 0);   // eyes face along the orbit
      Box(-0.05f, 0.02f, -0.14f, 0.04f, 0.05f, 0.01f, Color{20, 20, 40, 255});
      Box(0.05f, 0.02f, -0.14f, 0.04f, 0.05f, 0.01f, Color{20, 20, 40, 255});
      rlPopMatrix();
      break;
    }
    default: break;
  }
}

// ------------------------------------------------------------------ item skins
void SetItemSkin(int id, float t) { g_itemSkin = id; if (t >= 0) g_itemT = t; }
int ItemSkin() { return g_itemSkin; }

Color ItemSkinColor(Color c) {
  if (g_itemSkin <= 0) return c;
  const float lum = (0.30f * c.r + 0.59f * c.g + 0.11f * c.b) / 255.0f;
  const float t = g_itemT;
  Color out = c;
  switch (g_itemSkin) {
    case 1:  // camo
      out = lum < 0.30f ? Color{52, 62, 38, 255} : lum < 0.60f ? Color{96, 110, 60, 255} : Color{150, 128, 84, 255};
      break;
    case 2:  // candy
      out = lum < 0.35f ? Color{110, 220, 180, 255} : lum < 0.65f ? Color{245, 120, 175, 255} : Color{255, 250, 250, 255};
      break;
    case 3: out = Mix(Color{120, 78, 10, 255}, Color{255, 222, 100, 255}, lum * 1.2f); break;   // gold
    case 4: out = Mix(Color{50, 100, 160, 255}, Color{225, 248, 255, 255}, lum * 1.15f); break;  // frost
    case 5: {  // neon: dark body, the bright parts glow and pulse cyan <-> pink
      Color glow = Mix(Color{40, 240, 255, 255}, Color{255, 60, 210, 255}, Pulse(t, 2.0f));
      out = lum < 0.45f ? Color{22, 22, 32, 255} : Mix(Scale(glow, 0.6f), glow, Pulse(t, 6.0f));
      break;
    }
    case 6: {  // lava: black rock, bright parts flow orange -> yellow
      out = lum < 0.40f ? Color{40, 30, 28, 255}
                        : Mix(Color{255, 80, 20, 255}, Color{255, 220, 70, 255}, Pulse(t, 3.0f, lum * 8.0f));
      break;
    }
    case 7: out = Hue(t * 0.15f + lum * 0.6f, 0.75f, 0.45f + lum * 0.6f); break;  // galaxy shimmer
    default: break;
  }
  out.a = c.a;
  return out;
}

// ------------------------------------------------------------------ tombstones
void DrawTombstone(int id, Vector3 pos, float yaw, float age, float life) {
  // rise out of the ground in 0.5 s, sink back in the last 0.8 s
  const float rise = Clamp01(age / 0.5f) * Clamp01((life - age) / 0.8f);
  const float ease = rise * rise * (3.0f - 2.0f * rise);
  if (ease <= 0.01f) return;
  const float t = age;
  rlPushMatrix();
  rlTranslatef(pos.x, pos.y, pos.z);
  rlRotatef(yaw * 57.2958f, 0, 1, 0);
  // dirt mound (all kinds)
  Box(0, 0.04f, 0, 0.9f * ease, 0.08f, 0.6f * ease, Color{96, 70, 46, 255});
  rlTranslatef(0, -1.2f * (1.0f - ease), 0);
  switch (id) {
    case -1: {  // environment (no killer): yellow-black warning post
      Box(0, 0.45f, 0, 0.08f, 0.9f, 0.08f, Color{80, 80, 90, 255});
      Color y{250, 200, 40, 255};
      BoxW(0, 0.95f, 0, 0.42f, 0.30f, 0.05f, y);
      Box(0, 1.00f, -0.03f, 0.06f, 0.14f, 0.01f, Color{30, 30, 30, 255});
      Box(0, 0.88f, -0.03f, 0.06f, 0.05f, 0.01f, Color{30, 30, 30, 255});
      break;
    }
    case 1: {  // classic rounded grave with R.I.P bars and a grass tuft
      Color stone{150, 154, 162, 255};
      BoxW(0, 0.40f, 0, 0.55f, 0.70f, 0.16f, stone);
      Box(0, 0.80f, 0, 0.45f, 0.10f, 0.16f, stone);
      Box(0, 0.88f, 0, 0.30f, 0.06f, 0.16f, stone);
      for (int i = 0; i < 3; ++i) Box(-0.12f + i * 0.12f, 0.60f, -0.085f, 0.08f, 0.10f, 0.01f, Color{90, 94, 102, 255});
      Box(0, 0.40f, -0.085f, 0.34f, 0.03f, 0.01f, Color{90, 94, 102, 255});
      Box(0.24f, 0.08f, -0.14f, 0.10f, 0.08f, 0.06f, Color{80, 170, 70, 255});
      break;
    }
    case 2: {  // wooden cross + a red flower
      Color wood{140, 96, 56, 255};
      BoxW(0, 0.50f, 0, 0.10f, 1.0f, 0.10f, wood);
      BoxW(0, 0.72f, 0, 0.55f, 0.10f, 0.10f, wood);
      Box(0.18f, 0.10f, -0.18f, 0.03f, 0.18f, 0.03f, Color{70, 150, 60, 255});
      Box(0.18f, 0.21f, -0.18f, 0.10f, 0.08f, 0.10f, Color{230, 50, 70, 255});
      Box(0.18f, 0.21f, -0.18f, 0.04f, 0.09f, 0.04f, Color{255, 220, 60, 255});
      break;
    }
    case 3: {  // golden monument (obelisk)
      Color gold{232, 186, 52, 255};
      BoxW(0, 0.12f, 0, 0.60f, 0.20f, 0.60f, Color{200, 160, 40, 255});
      for (int i = 0; i < 5; ++i) Box(0, 0.32f + i * 0.22f, 0, 0.34f - i * 0.05f, 0.22f, 0.34f - i * 0.05f, Scale(gold, 1.0f - i * 0.03f));
      Box(0, 1.45f, 0, 0.08f, 0.10f, 0.08f, Color{255, 245, 190, 255});
      Box(0, 0.55f, -0.17f, 0.18f, 0.18f, 0.01f, Color{170, 120, 20, 255});
      break;
    }
    case 4: {  // cartoon coffin, standing; the lid is slightly open and wobbles
      Color wood{110, 66, 40, 255};
      BoxW(0, 0.25f, 0.02f, 0.44f, 0.50f, 0.22f, wood);
      BoxW(0, 0.75f, 0.02f, 0.56f, 0.50f, 0.22f, wood);
      BoxW(0, 1.08f, 0.02f, 0.40f, 0.18f, 0.22f, wood);
      rlPushMatrix();
      rlTranslatef(0.28f, 0, -0.10f);
      rlRotatef(-14.0f - 4.0f * std::sin(t * 5.0f), 0, 1, 0);
      Box(-0.28f, 0.70f, 0, 0.54f, 0.95f, 0.04f, Color{140, 86, 52, 255});
      Box(-0.28f, 0.80f, -0.025f, 0.06f, 0.30f, 0.01f, Color{230, 200, 120, 255});
      Box(-0.28f, 0.86f, -0.025f, 0.20f, 0.06f, 0.01f, Color{230, 200, 120, 255});
      rlPopMatrix();
      break;
    }
    case 5: {  // giant skull: glowing eye sockets that pulse, jaw chatters
      Color bone{236, 232, 220, 255};
      BoxW(0, 0.75f, 0, 0.80f, 0.62f, 0.70f, bone);
      Box(0, 0.36f + 0.03f * std::sin(t * 9.0f), -0.05f, 0.56f, 0.18f, 0.50f, bone);
      Color glow = Mix(Color{120, 10, 10, 255}, Color{255, 60, 40, 255}, Pulse(t, 4.0f));
      Box(-0.18f, 0.78f, -0.355f, 0.18f, 0.16f, 0.02f, glow);
      Box(0.18f, 0.78f, -0.355f, 0.18f, 0.16f, 0.02f, glow);
      Box(0, 0.60f, -0.355f, 0.08f, 0.10f, 0.02f, Color{40, 30, 30, 255});
      for (int i = 0; i < 4; ++i) Box(-0.18f + i * 0.12f, 0.45f, -0.255f, 0.07f, 0.06f, 0.02f, WHITE);
      // smoke curling up
      for (int i = 0; i < 4; ++i) {
        float ph = std::fmod(t * 0.5f + i * 0.25f, 1.0f);
        Box(std::sin(ph * 6.0f + i) * 0.2f, 1.1f + ph * 1.0f, 0, 0.16f * (1 - ph) + 0.05f, 0.16f * (1 - ph) + 0.05f,
            0.16f * (1 - ph) + 0.05f, Color{90, 90, 100, (unsigned char)(140 * (1 - ph))});
      }
      break;
    }
    case 6: {  // crystal shard: spinning stacked crystal with a pulsing glow shell
      Color c1{90, 220, 255, 255}, c2{170, 120, 255, 255};
      rlPushMatrix();
      rlTranslatef(0, 0.15f + 0.05f * std::sin(t * 2.0f), 0);
      rlRotatef(t * 50.0f, 0, 1, 0);
      for (int i = 0; i < 5; ++i) {
        float w = 0.42f - std::fabs(i - 1.5f) * 0.10f;
        rlPushMatrix();
        rlRotatef(45.0f * i, 0, 1, 0);
        Box(0, 0.25f + i * 0.22f, 0, w, 0.24f, w, Mix(c1, c2, i / 4.0f));
        rlPopMatrix();
      }
      float g = Pulse(t, 3.0f);
      DrawCube({0, 0.75f, 0}, 0.7f + 0.1f * g, 1.3f, 0.7f + 0.1f * g, Color{140, 220, 255, (unsigned char)(40 + 50 * g)});
      rlPopMatrix();
      break;
    }
    case 7: {  // gravity vortex: purple rings spin on the ground, the stone emerges from the middle
      rlPushMatrix();
      rlTranslatef(0, 1.2f * (1.0f - ease) + 0.05f, 0);   // the vortex stays on the ground
      for (int r = 0; r < 3; ++r) Ring(0.0f, 0.35f + r * 0.25f, 0.09f, 10 + r * 4, Color{170, 90, 255, 255}, t * (2.5f - r * 0.6f));
      DrawCylinder({0, -0.02f, 0}, 0.9f, 0.9f, 0.02f, 18, Color{40, 10, 70, 160});
      rlPopMatrix();
      Color stone{70, 50, 110, 255};
      BoxW(0, 0.45f, 0, 0.50f, 0.80f, 0.18f, stone);
      Box(0, 0.88f, 0, 0.38f, 0.10f, 0.18f, stone);
      Color glow = Mix(Color{150, 80, 255, 255}, Color{230, 200, 255, 255}, Pulse(t, 4.0f));
      DrawSphereEx({0, 0.60f, -0.10f}, 0.09f, 6, 6, glow);   // a small orb set into the stone
      for (int i = 0; i < 6; ++i) {                            // shards orbiting the stone
        float a = t * 1.8f + i * 1.047f;
        Box(std::cos(a) * 0.55f, 0.5f + 0.3f * std::sin(t * 2 + i), std::sin(a) * 0.55f, 0.07f, 0.07f, 0.07f, glow);
      }
      break;
    }
    default: {  // 0: plain default stone
      Color stone{130, 134, 140, 255};
      BoxW(0, 0.35f, 0, 0.46f, 0.60f, 0.14f, stone);
      Box(0, 0.70f, 0, 0.34f, 0.10f, 0.14f, stone);
      Box(0, 0.45f, -0.075f, 0.24f, 0.04f, 0.01f, Color{80, 84, 90, 255});
      break;
    }
  }
  rlPopMatrix();
}

}  // namespace bf::gfx

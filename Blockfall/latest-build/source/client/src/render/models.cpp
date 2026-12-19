// Procedural blocky models for Blockfall: humanoids, first-person item view models and thrown projectiles.
// Pure raylib + rlgl drawing. No textures, no shaders, no allocation, no static state.
// raymath is unavailable, so the few maths helpers we need live at the top of this file.

#include "models.h"

#include "rlgl.h"

#include <cmath>

#include "cosmetics_draw.h"

// Item skins (shop): every DrawCube in this file passes its color through the active item skin, which is only
// switched on around the held-item drawing (SetItemSkin); when it is off the color is unchanged.
namespace bf::gfx { namespace { inline void SkinnedCube(Vector3 p, float w, float h, float d, Color c) {
  ::DrawCube(p, w, h, d, ItemSkinColor(c));
} } }
#define DrawCube(...) ::bf::gfx::SkinnedCube(__VA_ARGS__)

namespace bf::gfx {
namespace {

constexpr float kPi = 3.14159265358979f;
constexpr float kRad2Deg = 57.29577951308f;

// ---------------------------------------------------------------------------
// Small maths helpers
// ---------------------------------------------------------------------------
float Clamp01(float v) { return v < 0.0f ? 0.0f : (v > 1.0f ? 1.0f : v); }
float Lerp(float a, float b, float t) { return a + (b - a) * t; }
float Smooth(float t) { t = Clamp01(t); return t * t * (3.0f - 2.0f * t); }

unsigned char LerpByte(unsigned char a, unsigned char b, float t) {
  return (unsigned char)((float)a + ((float)b - (float)a) * t);
}

Color MixColor(Color a, Color b, float t) {
  t = Clamp01(t);
  return Color{LerpByte(a.r, b.r, t), LerpByte(a.g, b.g, t), LerpByte(a.b, b.b, t), 255};
}

// Push a color toward bright red (damage feedback).
Color TintRed(Color c, float amount) {
  return MixColor(c, Color{255, 34, 26, 255}, amount);
}

// Desaturated, darker palette used for corpses.
Color DeadTone(Color c) {
  const float lum = 0.30f * (float)c.r + 0.59f * (float)c.g + 0.11f * (float)c.b;
  const unsigned char g = (unsigned char)(58.0f + lum * 0.50f);
  return Color{g, g, g, 255};
}

// ---------------------------------------------------------------------------
// First-person helpers (view space: +X right, +Y up, -Z forward)
// ---------------------------------------------------------------------------
// Forearm entering the frame from the lower right; the wrist ends near the origin.
void DrawVmForearm(Color sleeve) {
  const int keepSkin = ItemSkin();
  SetItemSkin(0, 0);
  rlPushMatrix();
  rlTranslatef(0.05f, -0.02f, 0.05f);
  rlRotatef(-20.0f, 1.0f, 0.0f, 0.0f);
  rlRotatef(10.0f, 0.0f, 0.0f, 1.0f);
  DrawCube({0.0f, -0.15f, 0.0f}, 0.11f, 0.30f, 0.12f, sleeve);
  rlPopMatrix();
  SetItemSkin(keepSkin, -1.0f);
}

// Skin fist around the grip.
void DrawVmHand(Color skin) {
  const int keepSkin = ItemSkin();
  SetItemSkin(0, 0);
  DrawCube({0.0f, -0.05f, 0.02f}, 0.11f, 0.12f, 0.11f, skin);
  DrawCube({0.04f, 0.02f, -0.03f}, 0.05f, 0.05f, 0.05f, skin);  // thumb
  SetItemSkin(keepSkin, -1.0f);
}

Color ItemColor(int item) {
  const ItemInfo& i = GetItemInfo(item);
  return Color{i.r, i.g, i.b, 255};
}

// Potion bottle centered at the origin, about 0.12 wide and 0.24 tall (scale for third person).
void DrawPotion(int item) {
  DrawCube({0.0f, -0.02f, 0.0f}, 0.10f, 0.10f, 0.10f, ItemColor(item));           // liquid
  DrawCube({0.0f, 0.065f, 0.0f}, 0.045f, 0.06f, 0.045f, Color{215, 225, 235, 255}); // neck
  DrawCube({0.0f, 0.11f, 0.0f}, 0.05f, 0.035f, 0.05f, Color{140, 96, 54, 255});    // cork
  DrawCube({0.0f, 0.0f, 0.0f}, 0.12f, 0.14f, 0.12f, Color{220, 230, 240, 90});      // glass
  DrawCubeWires({0.0f, 0.0f, 0.0f}, 0.121f, 0.141f, 0.121f, Color{240, 245, 250, 200});
}

// Apple centered at the origin, about 0.14 wide.
void DrawApple() {
  const Color red{220, 40, 40, 255}, darkRed{170, 28, 30, 255};
  DrawCube({0.0f, 0.0f, 0.0f}, 0.14f, 0.12f, 0.14f, red);
  DrawCube({0.0f, -0.01f, 0.0f}, 0.11f, 0.15f, 0.11f, darkRed);
  DrawCube({0.0f, 0.09f, 0.0f}, 0.02f, 0.05f, 0.02f, Color{100, 66, 34, 255});  // stem
  DrawCube({0.03f, 0.10f, 0.0f}, 0.05f, 0.02f, 0.03f, Color{70, 170, 60, 255});  // leaf
}

// Medkit centered at the origin, 0.22 x 0.16 x 0.08, red cross on the -Z face.
void DrawMedkit() {
  const Color red{214, 36, 36, 255};
  DrawCube({0.0f, 0.0f, 0.0f}, 0.22f, 0.16f, 0.08f, Color{245, 245, 245, 255});
  DrawCubeWires({0.0f, 0.0f, 0.0f}, 0.221f, 0.161f, 0.081f, Color{150, 150, 150, 255});
  DrawCube({0.0f, 0.0f, -0.043f}, 0.11f, 0.035f, 0.01f, red);
  DrawCube({0.0f, 0.0f, -0.043f}, 0.035f, 0.11f, 0.01f, red);
  DrawCube({0.0f, 0.10f, 0.0f}, 0.10f, 0.03f, 0.03f, Color{110, 110, 116, 255});  // handle
}

// Throwable ball (shock bomb / snowball / warp orb / grenade) centered at the origin, radius r.
void DrawThrowable(int item, float r) {
  switch (item) {
    case ItemShockBomb:
      DrawSphereEx({0, 0, 0}, r, 7, 7, Color{70, 170, 255, 255});
      DrawCube({0, 0, 0}, r * 1.1f, r * 1.1f, r * 1.1f, Color{190, 235, 255, 255});
      DrawCubeWires({0, 0, 0}, r * 2.6f, r * 0.3f, r * 2.6f, Color{120, 240, 255, 255});
      DrawCubeWires({0, 0, 0}, r * 0.3f, r * 2.6f, r * 2.6f, Color{120, 240, 255, 255});
      DrawCubeWires({0, 0, 0}, r * 2.6f, r * 2.6f, r * 0.3f, Color{120, 240, 255, 255});
      break;
    case ItemSnowball:
      DrawSphereEx({0, 0, 0}, r, 7, 7, Color{240, 248, 255, 255});
      DrawCube({r * 0.5f, r * 0.4f, -r * 0.6f}, r * 0.35f, r * 0.35f, r * 0.35f, Color{200, 225, 245, 255});
      DrawCube({-r * 0.6f, -r * 0.2f, -r * 0.5f}, r * 0.3f, r * 0.3f, r * 0.3f, Color{200, 225, 245, 255});
      break;
    case ItemWarpOrb:
      DrawSphereEx({0, 0, 0}, r, 7, 7, Color{170, 80, 230, 255});
      DrawCube({0, 0, 0}, r * 1.0f, r * 1.0f, r * 1.0f, Color{255, 120, 255, 255});
      break;
    default:  // grenade
      DrawSphereEx({0, 0, 0}, r, 6, 6, Color{52, 84, 42, 255});
      DrawCube({0, r * 1.05f, 0}, r * 0.65f, r * 0.45f, r * 0.65f, Color{122, 124, 128, 255});
      DrawCube({r * 0.6f, r * 1.05f, 0}, r * 0.5f, r * 0.25f, r * 0.35f, Color{178, 180, 184, 255});
      break;
  }
}

// Shovel pointing up along +Y: handle from y -0.1 to 0.55, blade at the top end (used scaled in both views).
void DrawShovel() {
  DrawCube({0.0f, 0.22f, 0.0f}, 0.045f, 0.70f, 0.045f, Color{140, 96, 54, 255});   // handle
  DrawCube({0.0f, -0.14f, 0.0f}, 0.14f, 0.04f, 0.05f, Color{110, 76, 42, 255});    // grip bar
  DrawCube({0.0f, 0.64f, 0.0f}, 0.20f, 0.20f, 0.025f, Color{168, 172, 182, 255});  // blade
  DrawCube({0.0f, 0.77f, 0.0f}, 0.14f, 0.07f, 0.024f, Color{190, 194, 204, 255});  // blade tip
  DrawCubeWires({0.0f, 0.64f, 0.0f}, 0.201f, 0.201f, 0.026f, Color{90, 92, 100, 255});
}

// Bow held upright in the XY plane (string toward +Z): a curved limb made of 5 angled segments.
void DrawBow(bool drawn) {
  const Color wood{150, 100, 50, 255};
  const float seg[5][3] = {{0.0f, 0.0f, 0.0f}, {0.12f, 0.03f, 22.0f}, {-0.12f, 0.03f, -22.0f},
                           {0.23f, 0.08f, 40.0f}, {-0.23f, 0.08f, -40.0f}};
  for (const auto& sgm : seg) {
    rlPushMatrix();
    rlTranslatef(0.0f, sgm[0], -sgm[1]);
    rlRotatef(sgm[2], 1.0f, 0.0f, 0.0f);
    DrawCube({0, 0, 0}, 0.035f, 0.13f, 0.035f, wood);
    rlPopMatrix();
  }
  const float pull = drawn ? 0.10f : 0.0f;
  DrawCube({0.0f, 0.15f, 0.0f + pull * 0.5f}, 0.008f, 0.30f, 0.008f, Color{235, 235, 235, 255});   // upper string
  DrawCube({0.0f, -0.15f, 0.0f + pull * 0.5f}, 0.008f, 0.30f, 0.008f, Color{235, 235, 235, 255});  // lower string
  // nocked arrow pointing forward (-Z)
  DrawCube({0.0f, 0.0f, -0.10f + pull}, 0.015f, 0.015f, 0.42f, Color{200, 170, 120, 255});
  DrawCube({0.0f, 0.0f, -0.32f + pull}, 0.03f, 0.03f, 0.05f, Color{170, 175, 185, 255});
}

bool IsThrowable(int item) {
  return item == ItemGrenade || item == ItemShockBomb || item == ItemSnowball || item == ItemWarpOrb;
}
bool IsPotion(int item) { return GetItemInfo(item).cat == CatBuff; }

// ---------------------------------------------------------------------------
// Physics items (2026-12). Shapes and colors follow the owner's reference sheet: chunky toy-like silhouettes,
// strong color per item. Every model is centered at the origin with its "forward" (barrel) along -Z, about
// 0.5 long, so it can be used in first person (as is) and in third person (rotated onto the arm).
// ---------------------------------------------------------------------------
void Box(float x, float y, float z, float w, float h, float d, Color c) { DrawCube({x, y, z}, w, h, d, c); }
void BoxW(float x, float y, float z, float w, float h, float d, Color c, Color line) {
  DrawCube({x, y, z}, w, h, d, c);
  DrawCubeWires({x, y, z}, w + 0.004f, h + 0.004f, d + 0.004f, line);
}

// t = seconds (glow pulse), held = gravity gun: cell value of the held block (0 none)
void DrawPhysicsItem(int item, float t, int held) {
  const Color ink{30, 32, 40, 255};
  const float pulse = 0.5f + 0.5f * std::sin(t * 6.0f);
  switch (item) {
    case ItemGustCannon: {  // white/blue blaster, cyan glowing ring muzzle, orange status light
      const Color white{228, 232, 240, 255}, blue{40, 120, 230, 255}, cyan{90, 235, 255, 255}, dark{60, 64, 76, 255};
      BoxW(0, 0, 0.02f, 0.17f, 0.17f, 0.30f, white, ink);            // body
      Box(0, 0.06f, 0.02f, 0.175f, 0.05f, 0.24f, blue);              // top stripe
      Box(0.088f, 0, -0.02f, 0.01f, 0.07f, 0.07f, Color{255, 170, 40, 255});  // status light (side)
      BoxW(0, 0, -0.20f, 0.13f, 0.13f, 0.16f, dark, ink);            // barrel
      for (int i = 0; i < 3; ++i) Box(0, 0, -0.15f - i * 0.05f, 0.15f, 0.15f, 0.018f, blue);  // rings
      Box(0, 0, -0.285f, 0.16f, 0.16f, 0.02f, Color{(unsigned char)(120 + 100 * pulse), 245, 255, 255});
      Box(0, 0, -0.29f, 0.10f, 0.10f, 0.02f, cyan);                  // glowing core
      BoxW(0, -0.12f, 0.10f, 0.07f, 0.15f, 0.08f, dark, ink);        // grip
      Box(0, 0.11f, 0.08f, 0.05f, 0.04f, 0.08f, blue);               // rear sight
      break;
    }
    case ItemBubbleCannon: {  // silver body, purple caps, wide bell muzzle with a little bubble
      const Color silver{196, 200, 214, 255}, purple{150, 80, 220, 255}, pink{255, 120, 220, 255};
      BoxW(0, 0, 0.04f, 0.14f, 0.14f, 0.26f, silver, ink);
      Box(0, 0.075f, 0.10f, 0.09f, 0.04f, 0.09f, purple);            // top knob
      Box(0, 0.11f, 0.10f, 0.05f, 0.05f, 0.05f, purple);
      BoxW(0, 0, -0.14f, 0.18f, 0.18f, 0.10f, purple, ink);          // bell
      Box(0, 0, -0.195f, 0.13f, 0.13f, 0.01f, pink);
      Box(0.073f, -0.01f, 0.06f, 0.01f, 0.06f, 0.06f, pink);        // gem
      BoxW(0, -0.11f, 0.11f, 0.065f, 0.14f, 0.08f, Color{70, 64, 90, 255}, ink);  // grip
      DrawSphereEx({0, 0, -0.27f}, 0.06f + 0.01f * pulse, 6, 6, Color{230, 210, 255, 110});
      break;
    }
    case ItemGravityGun: {  // yellow + black hazard stripes, black claws, blue core
      const Color yellow{250, 192, 40, 255}, black{34, 34, 38, 255}, blue{80, 190, 255, 255};
      BoxW(0, 0, 0.04f, 0.17f, 0.15f, 0.30f, yellow, ink);
      for (int i = 0; i < 3; ++i) Box(0, 0.077f, 0.12f - i * 0.07f, 0.176f, 0.012f, 0.03f, black);  // stripes
      Box(0.086f, 0, 0.02f, 0.012f, 0.06f, 0.06f, blue);             // side core window
      BoxW(0, 0, -0.15f, 0.10f, 0.10f, 0.08f, black, ink);           // neck
      Box(0, 0, -0.19f, 0.06f, 0.06f, 0.02f, Color{150, 225, 255, 255});
      for (int k = 0; k < 3; ++k) {                                   // three claws, opening outward
        const float a = float(k) * 2.0944f + 0.5f;
        const float cx = std::cos(a) * 0.075f, cy = std::sin(a) * 0.075f;
        Box(cx, cy, -0.22f, 0.035f, 0.035f, 0.10f, black);
        Box(cx * 1.35f, cy * 1.35f, -0.285f, 0.03f, 0.03f, 0.05f, black);
      }
      BoxW(0, -0.11f, 0.12f, 0.065f, 0.14f, 0.08f, black, ink);      // grip
      if (held) {  // the grabbed block floats in front, inside a blue field
        const Color bc = held == 12 ? Color{150, 150, 160, 255} : held == 13 ? Color{120, 130, 140, 255}
                                                                          : Color{196, 140, 82, 255};
        rlPushMatrix();
        rlTranslatef(0, 0, -0.52f);
        rlRotatef(t * 40.0f, 0.3f, 1.0f, 0.2f);
        BoxW(0, 0, 0, 0.26f, 0.26f, 0.26f, bc, Color{90, 60, 40, 255});
        rlPopMatrix();
        DrawCubeWires({0, 0, -0.52f}, 0.36f + 0.03f * pulse, 0.36f + 0.03f * pulse, 0.36f + 0.03f * pulse, blue);
      }
      break;
    }
    case ItemPogo: {  // red T handle with orange grips, yellow shaft, steel spring, yellow foot pegs
      const Color red{232, 64, 48, 255}, orange{255, 150, 40, 255}, yellow{250, 192, 40, 255}, steel{170, 175, 185, 255};
      // drawn upright along +Y (handle on top), centered on the shaft
      BoxW(0, 0.30f, 0, 0.36f, 0.05f, 0.05f, red, ink);              // handle bar
      Box(-0.16f, 0.30f, 0, 0.06f, 0.065f, 0.065f, orange);
      Box(0.16f, 0.30f, 0, 0.06f, 0.065f, 0.065f, orange);
      BoxW(0, 0.08f, 0, 0.06f, 0.42f, 0.06f, yellow, ink);           // shaft
      BoxW(0, -0.12f, 0, 0.20f, 0.03f, 0.08f, yellow, ink);          // foot pegs
      for (int i = 0; i < 5; ++i) Box(0, -0.17f - i * 0.035f, 0, 0.08f, 0.018f, 0.08f, steel);  // spring
      Box(0, -0.36f, 0, 0.07f, 0.04f, 0.07f, Color{50, 50, 56, 255});  // rubber tip
      break;
    }
    case ItemTowerCharge: {  // red block, black straps, black display with red digits, detonator
      const Color red{214, 44, 38, 255}, black{30, 30, 34, 255};
      BoxW(0, 0, 0, 0.24f, 0.20f, 0.20f, red, ink);
      Box(0, 0, 0, 0.245f, 0.205f, 0.04f, black);                    // straps
      Box(0.07f, 0, 0, 0.04f, 0.205f, 0.205f, black);
      Box(-0.03f, 0.02f, -0.104f, 0.12f, 0.06f, 0.01f, black);       // display (front face)
      const bool on = std::fmod(t, 0.5f) < 0.3f;
      for (int i = 0; i < 3; ++i)
        Box(-0.07f + i * 0.04f, 0.02f, -0.11f, 0.025f, 0.035f, 0.004f, on ? Color{255, 50, 40, 255} : Color{110, 20, 20, 255});
      Box(0, 0.12f, 0, 0.06f, 0.04f, 0.06f, Color{120, 120, 128, 255});  // detonator
      if (on) Box(0, 0.155f, 0, 0.025f, 0.03f, 0.025f, Color{255, 220, 60, 255});
      break;
    }
    case ItemSlimeBall: {  // wobbly green blob with droplets
      const float w = 1.0f + 0.08f * std::sin(t * 9.0f);
      rlPushMatrix();
      rlScalef(w, 2.0f - w, w);
      DrawSphereEx({0, 0, 0}, 0.11f, 7, 7, Color{110, 220, 40, 255});
      DrawSphereEx({0.03f, 0.04f, -0.03f}, 0.06f, 5, 5, Color{180, 255, 110, 255});
      rlPopMatrix();
      Box(0.10f, 0.08f, 0.02f, 0.035f, 0.035f, 0.035f, Color{120, 230, 50, 255});
      Box(-0.09f, -0.06f, 0.05f, 0.03f, 0.03f, 0.03f, Color{120, 230, 50, 255});
      break;
    }
    case ItemAirbag: {  // yellow cushion, white top with a blue up arrow
      const Color yellow{250, 196, 40, 255}, blue{50, 130, 240, 255};
      BoxW(0, -0.03f, 0, 0.30f, 0.08f, 0.24f, yellow, ink);
      Box(0, -0.08f, 0, 0.30f, 0.03f, 0.24f, Color{40, 40, 46, 255});
      Box(0, 0.02f, 0, 0.22f, 0.03f, 0.17f, WHITE);
      Box(0, 0.04f, 0.02f, 0.03f, 0.012f, 0.08f, blue);               // arrow shaft (points to -Z = "up" on the cushion)
      Box(0, 0.04f, -0.04f, 0.09f, 0.012f, 0.03f, blue);              // arrow head
      break;
    }
    case ItemGravityOrb: {  // dark purple swirl with a lighter ring and orbiting shards
      DrawSphereEx({0, 0, 0}, 0.11f, 7, 7, Color{70, 24, 130, 255});
      DrawSphereEx({0, 0, 0}, 0.07f + 0.015f * pulse, 6, 6, Color{190, 110, 255, 255});
      rlPushMatrix();
      rlRotatef(t * 120.0f, 0.2f, 1.0f, 0.1f);
      DrawCubeWires({0, 0, 0}, 0.30f, 0.02f, 0.30f, Color{200, 120, 255, 255});
      for (int i = 0; i < 3; ++i) {
        const float a = float(i) * 2.0944f;
        Box(std::cos(a) * 0.19f, 0, std::sin(a) * 0.19f, 0.04f, 0.04f, 0.04f, Color{50, 30, 70, 255});
      }
      rlPopMatrix();
      break;
    }
    case ItemReinforced:
    case ItemAnchor: {  // a block in hand: grey stone + yellow corners (reinforced) / cyan anchor (anchor)
      const Color stone{140, 140, 150, 255};
      BoxW(0, 0, 0, 0.20f, 0.20f, 0.20f, stone, Color{80, 80, 88, 255});
      if (item == ItemReinforced) {
        const Color gold{240, 180, 40, 255};
        for (int i = 0; i < 8; ++i)
          Box((i & 1) ? 0.085f : -0.085f, (i & 2) ? 0.085f : -0.085f, (i & 4) ? 0.085f : -0.085f, 0.05f, 0.05f, 0.05f, gold);
      } else {
        const Color cyan{60, 225, 245, 255};
        Box(0, 0.01f, -0.103f, 0.025f, 0.12f, 0.006f, cyan);           // anchor shaft
        Box(0, 0.06f, -0.103f, 0.07f, 0.02f, 0.006f, cyan);            // stock
        Box(0, -0.05f, -0.103f, 0.10f, 0.02f, 0.006f, cyan);           // arms
        Box(-0.05f, -0.03f, -0.103f, 0.02f, 0.04f, 0.006f, cyan);
        Box(0.05f, -0.03f, -0.103f, 0.02f, 0.04f, 0.006f, cyan);
      }
      break;
    }
    default:
      break;
  }
}

bool IsPhysicsItem(int item) { return item >= ItemGustCannon && item <= ItemAnchor; }

}  // namespace

// ---------------------------------------------------------------------------
// Slot colors
// ---------------------------------------------------------------------------
Color SlotColor(int slot) {
  const Color palette[10] = {
      Color{226, 54, 54, 255},    // 0 red
      Color{52, 104, 226, 255},   // 1 blue
      Color{52, 190, 86, 255},    // 2 green
      Color{242, 214, 58, 255},   // 3 yellow
      Color{242, 136, 40, 255},   // 4 orange
      Color{156, 74, 214, 255},   // 5 purple
      Color{46, 204, 208, 255},   // 6 cyan
      Color{238, 108, 186, 255},  // 7 pink
      Color{150, 218, 62, 255},   // 8 lime
      Color{232, 232, 224, 255},  // 9 white-ish
  };
  return palette[((slot % 10) + 10) % 10];
}

// ---------------------------------------------------------------------------
// Cosmetic palettes
// ---------------------------------------------------------------------------
namespace {
template <int N>
Color Pick(const Color (&a)[N], int i) { return a[(i % N + N) % N]; }
struct ShirtStyle { Color main, accent; int style; };  // style: 0 plain, 1 stripes, 2 hoodie, 3 jacket
ShirtStyle Shirt(int i) {
  static const ShirtStyle k[10] = {
      {{214, 56, 52, 255}, {245, 245, 245, 255}, 0},   // red tee
      {{52, 108, 220, 255}, {245, 245, 245, 255}, 0},  // blue tee
      {{60, 170, 80, 255}, {30, 90, 40, 255}, 0},      // green tee
      {{242, 200, 60, 255}, {180, 120, 30, 255}, 0},   // yellow tee
      {{40, 42, 50, 255}, {90, 92, 104, 255}, 2},      // black hoodie
      {{240, 240, 240, 255}, {52, 90, 200, 255}, 1},   // striped sailor
      {{120, 60, 180, 255}, {235, 235, 235, 255}, 3},  // purple jacket
      {{236, 120, 40, 255}, {60, 50, 40, 255}, 2},     // orange hoodie
      {{90, 110, 60, 255}, {60, 74, 40, 255}, 1},      // camo stripes
      {{236, 120, 180, 255}, {255, 255, 255, 255}, 3}, // pink jacket
  };
  return k[(i % 10 + 10) % 10];
}
}  // namespace

Color SkinColor(int i) {
  static const Color k[5] = {{255, 222, 190, 255}, {234, 192, 150, 255}, {204, 150, 106, 255},
                             {150, 100, 66, 255},  {98, 66, 46, 255}};
  return Pick(k, i);
}
Color HairColor(int i) {
  static const Color k[6] = {{32, 28, 32, 255},   {104, 64, 34, 255},   {228, 192, 104, 255},
                             {178, 74, 40, 255},  {214, 214, 220, 255}, {70, 120, 224, 255}};
  return Pick(k, i);
}
Color ShirtColor(int i) { return Shirt(i).main; }
Color PantsColor(int i) {
  static const Color k[6] = {{44, 58, 96, 255},  {32, 32, 38, 255},   {176, 154, 104, 255},
                             {122, 122, 130, 255}, {92, 62, 40, 255}, {150, 40, 44, 255}};
  return Pick(k, i);
}
Color ShoeColor(int i) {
  static const Color k[7] = {{240, 240, 240, 255}, {30, 30, 34, 255},  {204, 44, 44, 255}, {112, 72, 40, 255},
                             {52, 92, 204, 255},  {232, 192, 60, 255}, {60, 172, 84, 255}};
  return Pick(k, i);
}

// ---------------------------------------------------------------------------
// Blocky humanoid, feet at p.feet, facing local -Z, 1.8 units tall.
// ---------------------------------------------------------------------------
void DrawHumanoid(const HumanoidPose& p) {
  // Every part color passes through here: grey when dead, red flash when hurt.
  const auto col = [&p](Color c) {
    return TintRed(p.dead ? DeadTone(c) : c, p.hurtFlash);
  };

  const Look& lk = p.look;
  const bool female = lk.part[LookBody] == 1;
  const ShirtStyle shirt = Shirt(lk.part[LookShirt]);
  Outfit outfit;
  const bool hasOutfit = OutfitColors(lk.Cos(CosSkin), p.time, outfit);
  const Color pants = col(hasOutfit ? outfit.pants : PantsColor(lk.part[LookPants]));
  const Color skin = col(SkinColor(lk.part[LookSkin]));
  const Color hair = col(HairColor(lk.part[LookHair]));
  const Color shoe = col(hasOutfit ? outfit.shoe : ShoeColor(lk.part[LookShoes]));
  const Color eye = col(Color{26, 24, 30, 255});
  const Color sleeve = col(hasOutfit ? outfit.shirt : shirt.main);
  const Color accent = col(hasOutfit ? outfit.accent : shirt.accent);
  const Color steel = col(Color{186, 192, 202, 255});
  const Color gold = col(Color{222, 178, 52, 255});
  const Color wood = col(Color{118, 80, 46, 255});
  const Color gunDark = col(Color{48, 50, 56, 255});
  const Color gunLight = col(Color{104, 108, 116, 255});
  const Color block = col(Color{196, 140, 82, 255});
  const Color team = col(SlotColor(p.slot));

  // Gait: legs and the free arm swing around their pivots, opposite phases.
  const float swing = p.dead ? 0.0f : std::sin(p.walkPhase) * 35.0f * p.walkAmount;
  const float ragNow = p.dead ? 0.0f : Clamp01(p.ragdoll);  // knocked off the feet: limbs flail

  rlPushMatrix();
  // Lift a corpse slightly so its body rests on the ground instead of sinking in.
  rlTranslatef(p.feet.x, p.feet.y + (p.dead ? 0.30f : 0.0f), p.feet.z);
  rlRotatef(p.yaw * kRad2Deg, 0.0f, 1.0f, 0.0f);
  if (p.dead) rlRotatef(90.0f, 1.0f, 0.0f, 0.0f);  // fall flat on the back
  const float rag = ragNow;
  if (rag > 0.0f) {  // tumble around the hips
    rlTranslatef(0.0f, 0.9f, 0.0f);
    rlRotatef(p.tumble * kRad2Deg * rag, 1.0f, 0.0f, 0.0f);
    rlRotatef(std::sin(p.tumble * 0.7f) * 30.0f * rag, 0.0f, 0.0f, 1.0f);
    rlTranslatef(0.0f, -0.9f, 0.0f);
  }
  const float flail = std::sin(p.time * 14.0f);
  // pogo stick: you stand on it, the handle at chest height
  if (p.held == ItemPogo && !p.dead) {
    rlPushMatrix();
    rlTranslatef(0.0f, 0.62f, -0.22f);
    rlScalef(1.7f, 1.7f, 1.7f);
    SetItemSkin(lk.Cos(CosWeapon), p.time);
    DrawPhysicsItem(ItemPogo, p.time, 0);
    SetItemSkin(0, 0);
    rlPopMatrix();
  }

  // --- Legs (hip pivot at y = 0.75) with shoes ---
  const float legW = female ? 0.22f : 0.25f;
  for (int i = 0; i < 2; i++) {
    const float side = (i == 0) ? -0.14f : 0.14f;
    const float angle = ((i == 0) ? swing : -swing) + ragNow * ((i == 0) ? 35.0f : -25.0f) * (0.6f + 0.4f * std::sin(p.time * 11.0f + i));
    rlPushMatrix();
    rlTranslatef(side, 0.75f, 0.0f);
    rlRotatef(angle, 1.0f, 0.0f, 0.0f);
    DrawCube({0.0f, -0.33f, 0.0f}, legW, 0.66f, legW, pants);
    DrawCube({0.0f, -0.69f, -0.03f}, legW + 0.03f, 0.12f, legW + 0.09f, shoe);
    DrawCube({0.0f, -0.745f, -0.03f}, legW + 0.035f, 0.02f, legW + 0.095f, col(Color{60, 56, 52, 255}));  // sole
    rlPopMatrix();
  }

  // --- Torso + shirt style + outline ---
  const float torsoW = female ? 0.48f : 0.55f;
  DrawCube({0.0f, 1.075f, 0.0f}, torsoW, 0.65f, 0.30f, sleeve);
  if (hasOutfit) DrawOutfitDetails(lk.Cos(CosSkin), p.time, torsoW);
  else switch (shirt.style) {
    case 1:  // stripes
      for (int k = 0; k < 3; ++k) DrawCube({0.0f, 0.88f + k * 0.18f, 0.0f}, torsoW + 0.01f, 0.06f, 0.31f, accent);
      break;
    case 2:  // hoodie: pocket + hood on the back
      DrawCube({0.0f, 0.93f, -0.155f}, torsoW * 0.6f, 0.14f, 0.02f, accent);
      DrawCube({0.0f, 1.33f, 0.17f}, torsoW * 0.8f, 0.16f, 0.08f, sleeve);
      break;
    case 3:  // open jacket over a white shirt
      DrawCube({0.0f, 1.075f, -0.155f}, torsoW * 0.36f, 0.62f, 0.02f, accent);
      break;
    default:  // plain tee: collar
      DrawCube({0.0f, 1.385f, -0.13f}, 0.22f, 0.04f, 0.06f, accent);
      break;
  }
  DrawCube({0.0f, 0.77f, 0.0f}, torsoW + 0.01f, 0.05f, 0.31f, col(Color{40, 34, 30, 255}));  // belt
  DrawCube({-torsoW * 0.5f + 0.06f, 1.30f, -0.155f}, 0.07f, 0.07f, 0.015f, team);              // color badge
  DrawCubeWires({0.0f, 1.075f, 0.0f}, torsoW + 0.012f, 0.662f, 0.312f, BLACK);
  if (lk.Cos(CosBack) && !p.dead) DrawCosBack(lk.Cos(CosBack), p.time, Clamp01(p.walkAmount + ragNow), torsoW);

  // --- Head (neck pivot at y = 1.40, positive pitch tilts the face up) ---
  rlPushMatrix();
  rlTranslatef(0.0f, 1.40f, 0.0f);
  rlRotatef(p.pitch * kRad2Deg, 1.0f, 0.0f, 0.0f);
  DrawCube({0.0f, 0.175f, 0.0f}, 0.45f, 0.45f, 0.45f, skin);
  DrawCubeWires({0.0f, 0.175f, 0.0f}, 0.462f, 0.462f, 0.462f, BLACK);
  // Eyes on the -Z face make the facing direction unmistakable.
  DrawCube({-0.10f, 0.225f, -0.235f}, 0.08f, female ? 0.09f : 0.07f, 0.03f, eye);
  DrawCube({0.10f, 0.225f, -0.235f}, 0.08f, female ? 0.09f : 0.07f, 0.03f, eye);
  DrawCube({-0.085f, 0.24f, -0.245f}, 0.03f, 0.03f, 0.01f, WHITE);  // eye shine
  DrawCube({0.115f, 0.24f, -0.245f}, 0.03f, 0.03f, 0.01f, WHITE);
  if (female) {
    DrawCube({-0.10f, 0.285f, -0.24f}, 0.11f, 0.02f, 0.02f, eye);  // lashes
    DrawCube({0.10f, 0.285f, -0.24f}, 0.11f, 0.02f, 0.02f, eye);
    DrawCube({0.0f, 0.075f, -0.235f}, 0.09f, 0.025f, 0.02f, col(Color{200, 80, 90, 255}));  // lips
  } else {
    DrawCube({0.0f, 0.08f, -0.235f}, 0.10f, 0.02f, 0.02f, col(Color{120, 70, 60, 255}));   // mouth
  }
  // Hair: short cap for male, long hair down the back for female (hats cover the top).
  const int cosHat = lk.Cos(CosHat);
  const int hat = cosHat ? 0 : lk.part[LookHat];
  const bool hatCoversTop = cosHat ? CosHatCoversTop(cosHat) : (hat != 0 && hat != 6);
  if (!hatCoversTop) DrawCube({0.0f, 0.42f, 0.02f}, 0.47f, 0.08f, 0.47f, hair);
  DrawCube({0.0f, 0.26f, 0.215f}, 0.47f, 0.28f, 0.05f, hair);                   // back
  DrawCube({-0.228f, 0.30f, 0.06f}, 0.03f, 0.18f, 0.32f, hair);                 // sides
  DrawCube({0.228f, 0.30f, 0.06f}, 0.03f, 0.18f, 0.32f, hair);
  if (!hatCoversTop) DrawCube({0.0f, 0.37f, -0.215f}, 0.47f, 0.07f, 0.05f, hair);  // fringe
  if (female) {
    DrawCube({0.0f, 0.02f, 0.25f}, 0.44f, 0.42f, 0.07f, hair);                  // long hair
    DrawCube({-0.235f, 0.12f, 0.12f}, 0.04f, 0.30f, 0.22f, hair);
    DrawCube({0.235f, 0.12f, 0.12f}, 0.04f, 0.30f, 0.22f, hair);
  }
  // Hats
  switch (hat) {
    case 1:  // cap with a brim
      DrawCube({0.0f, 0.43f, 0.02f}, 0.48f, 0.12f, 0.48f, team);
      DrawCube({0.0f, 0.385f, -0.32f}, 0.44f, 0.03f, 0.22f, team);
      break;
    case 2:  // beanie with a pompom
      DrawCube({0.0f, 0.44f, 0.0f}, 0.49f, 0.16f, 0.49f, col(Color{200, 60, 70, 255}));
      DrawCube({0.0f, 0.37f, 0.0f}, 0.50f, 0.05f, 0.50f, col(Color{240, 240, 240, 255}));
      DrawCube({0.0f, 0.56f, 0.0f}, 0.12f, 0.10f, 0.12f, col(Color{240, 240, 240, 255}));
      break;
    case 3:  // top hat
      DrawCube({0.0f, 0.41f, 0.0f}, 0.62f, 0.04f, 0.62f, col(Color{28, 28, 32, 255}));
      DrawCube({0.0f, 0.60f, 0.0f}, 0.40f, 0.36f, 0.40f, col(Color{28, 28, 32, 255}));
      DrawCube({0.0f, 0.46f, 0.0f}, 0.41f, 0.06f, 0.41f, col(Color{180, 40, 50, 255}));
      break;
    case 4:  // cowboy hat
      DrawCube({0.0f, 0.42f, 0.0f}, 0.78f, 0.04f, 0.70f, col(Color{150, 100, 56, 255}));
      DrawCube({0.0f, 0.53f, 0.0f}, 0.42f, 0.20f, 0.42f, col(Color{150, 100, 56, 255}));
      DrawCube({0.0f, 0.46f, 0.0f}, 0.43f, 0.05f, 0.43f, col(Color{70, 44, 26, 255}));
      break;
    case 5:  // crown
      DrawCube({0.0f, 0.44f, 0.0f}, 0.46f, 0.10f, 0.46f, gold);
      for (int k = 0; k < 4; ++k) {
        float ox = (k % 2 == 0) ? 0.18f : -0.18f, oz = (k < 2) ? 0.18f : -0.18f;
        DrawCube({ox, 0.53f, oz}, 0.08f, 0.10f, 0.08f, gold);
      }
      DrawCube({0.0f, 0.45f, -0.235f}, 0.07f, 0.06f, 0.02f, col(Color{200, 40, 60, 255}));
      break;
    case 6:  // headband
      DrawCube({0.0f, 0.33f, 0.0f}, 0.475f, 0.06f, 0.475f, team);
      break;
    case 7:  // viking helmet with horns
      DrawCube({0.0f, 0.44f, 0.0f}, 0.49f, 0.14f, 0.49f, steel);
      DrawCube({-0.30f, 0.50f, 0.0f}, 0.10f, 0.08f, 0.08f, col(Color{240, 232, 210, 255}));
      DrawCube({0.30f, 0.50f, 0.0f}, 0.10f, 0.08f, 0.08f, col(Color{240, 232, 210, 255}));
      DrawCube({-0.36f, 0.60f, 0.0f}, 0.07f, 0.14f, 0.07f, col(Color{240, 232, 210, 255}));
      DrawCube({0.36f, 0.60f, 0.0f}, 0.07f, 0.14f, 0.07f, col(Color{240, 232, 210, 255}));
      break;
    case 0:
      if (cosHat) DrawCosHat(cosHat, p.time, Clamp01(p.walkAmount), team);
      break;
    case 8:  // party hat (stacked cubes)
      DrawCube({0.0f, 0.46f, 0.0f}, 0.30f, 0.10f, 0.30f, col(Color{80, 200, 230, 255}));
      DrawCube({0.0f, 0.56f, 0.0f}, 0.20f, 0.10f, 0.20f, col(Color{240, 90, 160, 255}));
      DrawCube({0.0f, 0.65f, 0.0f}, 0.10f, 0.08f, 0.10f, col(Color{250, 220, 70, 255}));
      break;
    default:
      break;
  }
  if (lk.Cos(CosFace)) DrawCosFace(lk.Cos(CosFace), p.time);
  rlPopMatrix();

  // --- Left arm (shoulder pivot, swings opposite the left leg) ---
  const float shoulder = torsoW * 0.5f + 0.075f;
  rlPushMatrix();
  rlTranslatef(-shoulder, 1.35f, 0.0f);
  rlRotatef(-swing + ragNow * (150.0f + 30.0f * flail), 1.0f, 0.0f, 0.0f);
  if (ragNow > 0.0f) rlRotatef(-35.0f * ragNow, 0.0f, 0.0f, 1.0f);
  DrawCube({0.0f, -0.325f, 0.0f}, female ? 0.17f : 0.20f, 0.65f, female ? 0.17f : 0.20f, sleeve);
  DrawCube({0.0f, -0.68f, 0.0f}, 0.17f, 0.12f, 0.17f, skin);
  rlPopMatrix();

  // --- Right arm: aimed by pitch, animated by the current action ---
  float armOffset = 0.0f, punch = 0.0f;
  if (p.actionT >= 0.0f) {
    const float k = Clamp01(p.actionT);
    if (p.held == ItemNone) {
      punch = std::sin(k * kPi);  // straight jab forward
    } else if (p.held == ItemApple || p.held == ItemMedkit || IsPotion(p.held)) {
      armOffset = 70.0f * std::sin(k * kPi);  // raise to the mouth (eat / drink)
    } else if (p.held == ItemSword || p.held == ItemKnockStick || p.held == ItemBlocks || p.held == ItemShovel) {
      // Sword chop: wind up high, sweep down-forward, recover.
      if (k < 0.30f) armOffset = 80.0f * Smooth(k / 0.30f);
      else if (k < 0.60f) armOffset = Lerp(80.0f, -60.0f, Smooth((k - 0.30f) / 0.30f));
      else armOffset = Lerp(-60.0f, 0.0f, Smooth((k - 0.60f) / 0.40f));
    } else if (p.held == ItemPistol || p.held == ItemBow) {
      // Pistol recoil: quick kick up, slow settle.
      const float kick = (k < 0.15f) ? (k / 0.15f) : (1.0f - (k - 0.15f) / 0.85f);
      armOffset = 22.0f * kick;
    } else {
      // Grenade / block: overhand throw then recover.
      if (k < 0.30f) armOffset = -70.0f * Smooth(k / 0.30f);
      else if (k < 0.55f) armOffset = Lerp(-70.0f, 50.0f, Smooth((k - 0.30f) / 0.25f));
      else armOffset = Lerp(50.0f, 0.0f, Smooth((k - 0.55f) / 0.45f));
    }
  }
  float aim = 90.0f + p.pitch * kRad2Deg + armOffset;  // 90 = straight forward
  if (ragNow > 0.0f) aim = Lerp(aim, 160.0f - 30.0f * flail, ragNow);
  if (p.held == ItemPogo) aim = 40.0f;  // both hands on the pogo handle

  rlPushMatrix();
  rlTranslatef(shoulder, 1.35f, -0.30f * punch);
  rlRotatef(aim, 1.0f, 0.0f, 0.0f);
  DrawCube({0.0f, -0.325f, 0.0f}, female ? 0.17f : 0.20f, 0.65f, female ? 0.17f : 0.20f, sleeve);
  DrawCube({0.0f, -0.68f, 0.0f}, 0.17f, 0.12f, 0.17f, skin);

  // Held items hang below the hand along local -Y (the arm's direction). The item skin colours them.
  SetItemSkin(p.dead ? 0 : lk.Cos(CosWeapon), p.time);
  switch (p.held) {
    case ItemBlocks:
      DrawCube({0.0f, -0.86f, 0.0f}, 0.25f, 0.25f, 0.25f, block);
      break;
    case ItemSword:  // handle, gold crossguard, long grey blade
      DrawCube({0.0f, -0.72f, 0.0f}, 0.06f, 0.16f, 0.06f, wood);
      DrawCube({0.0f, -0.80f, 0.0f}, 0.26f, 0.05f, 0.08f, gold);
      DrawCube({0.0f, -1.21f, 0.0f}, 0.08f, 0.78f, 0.08f, steel);
      break;
    case ItemPistol:  // barrel, lighter slide, grip angled down (+Z when aimed)
      DrawCube({0.0f, -0.86f, 0.0f}, 0.10f, 0.26f, 0.09f, gunDark);
      DrawCube({0.0f, -0.86f, -0.05f}, 0.08f, 0.24f, 0.05f, gunLight);
      DrawCube({0.0f, -0.73f, 0.09f}, 0.09f, 0.12f, 0.13f, gunDark);
      break;
    case ItemKnockStick: {  // long stick with a fluffy end
      const Color fluff = col(Color{250, 236, 150, 255});
      DrawCube({0.0f, -1.05f, 0.0f}, 0.06f, 0.75f, 0.06f, wood);
      DrawCube({0.0f, -1.46f, 0.0f}, 0.16f, 0.14f, 0.16f, fluff);
      DrawCube({0.03f, -1.52f, 0.03f}, 0.12f, 0.12f, 0.12f, fluff);
      break;
    }
    case ItemNone:
      break;
    case ItemShovel:  // held like the sword: blade at the far end of the arm direction (-Y)
      rlPushMatrix();
      rlTranslatef(0.0f, -0.74f, 0.0f);
      rlRotatef(180.0f, 1.0f, 0.0f, 0.0f);
      DrawShovel();
      rlPopMatrix();
      break;
    case ItemBow:
      rlPushMatrix();
      rlTranslatef(0.0f, -0.78f, 0.0f);
      rlRotatef(90.0f, 1.0f, 0.0f, 0.0f);  // upright when the arm points forward
      DrawBow(false);
      rlPopMatrix();
      break;
    case ItemPogo:
      break;  // drawn under the player
    default:
      if (IsPhysicsItem(p.held)) {  // forward (-Z) of the model along the arm (-Y)
        rlPushMatrix();
        rlTranslatef(0.0f, -0.92f, 0.0f);
        rlRotatef(-90.0f, 1.0f, 0.0f, 0.0f);
        rlScalef(1.1f, 1.1f, 1.1f);
        DrawPhysicsItem(p.held, p.time, p.grabbed);
        rlPopMatrix();
        break;
      }
      rlPushMatrix();
      rlTranslatef(0.0f, -0.84f, 0.0f);
      rlScalef(0.75f, 0.75f, 0.75f);
      if (IsThrowable(p.held)) DrawThrowable(p.held, 0.12f);
      else if (p.held == ItemApple) DrawApple();
      else if (p.held == ItemMedkit) DrawMedkit();
      else if (IsPotion(p.held)) DrawPotion(p.held);
      rlPopMatrix();
      break;
  }
  SetItemSkin(0, 0);
  rlPopMatrix();

  // Buff aura: small glowing cubes circling above the head, plus a shell when shielded.
  if (p.buffs && !p.dead) {
    for (int b = 0; b < BuffCount; ++b) {
      if (!(p.buffs & (1u << b))) continue;
      const float a = p.walkPhase * 0.5f + float(b) * (2.0f * kPi / BuffCount);
      DrawCube({std::cos(a) * 0.45f, 2.0f, std::sin(a) * 0.45f}, 0.08f, 0.08f, 0.08f, ItemColor(ItemSpeedPotion + b));
    }
    if (p.buffs & (1u << BuffShield)) DrawCubeWires({0.0f, 0.95f, 0.0f}, 0.9f, 2.0f, 0.9f, Color{200, 210, 225, 255});
  }

  rlPopMatrix();
}

// ---------------------------------------------------------------------------
// First-person view model (view space, camera at the origin looking -Z)
// ---------------------------------------------------------------------------
void DrawViewModel(const ViewModelState& s) {
  const float act = (s.actionT < 0.0f) ? 0.0f : Clamp01(s.actionT);
  const float equip = Clamp01(s.equipT);
  const float lower = (1.0f - equip) * 0.40f;
  const float bobX = std::cos(s.bobPhase) * 0.015f * s.bobAmount;
  const float bobY = -std::fabs(std::sin(s.bobPhase)) * 0.020f * s.bobAmount;

  Outfit vmOutfit;
  const Color sleeve = OutfitColors(s.look.Cos(CosSkin), s.time, vmOutfit) ? vmOutfit.shirt : ShirtColor(s.look.part[LookShirt]);
  const Color skin = SkinColor(s.look.part[LookSkin]);
  const Color steel{186, 192, 202, 255};
  const Color steelLight{228, 232, 238, 255};
  const Color gold{222, 178, 52, 255};
  const Color wood{118, 80, 46, 255};
  const Color gunDark{48, 50, 56, 255};
  const Color gunLight{104, 108, 116, 255};
  const Color lightGrey{178, 180, 184, 255};
  const Color blockColor{196, 140, 82, 255};
  const Color blockDark{118, 80, 46, 255};

  rlPushMatrix();
  rlTranslatef(0.30f + bobX, -0.28f + bobY - lower, -0.55f);
  rlRotatef(6.0f, 0.0f, 1.0f, 0.0f);  // angle the weapon slightly inward

  SetItemSkin(s.look.Cos(CosWeapon), s.time);
  switch (s.held) {
    case ItemSword: {  // ---------------------------------------------------- sword
      // Wind up to the upper right, sweep across to the lower left, recover.
      float zAng = 0.0f;
      float xAng = 0.0f;
      if (s.actionT >= 0.0f) {
        if (act < 0.15f) {
          const float k = Smooth(act / 0.15f);
          zAng = Lerp(0.0f, -40.0f, k);
          xAng = Lerp(0.0f, -10.0f, k);
        } else if (act < 0.50f) {
          const float k = Smooth((act - 0.15f) / 0.35f);
          zAng = Lerp(-40.0f, 125.0f, k);
          xAng = Lerp(-10.0f, 30.0f, k);
        } else {
          const float k = Smooth((act - 0.50f) / 0.50f);
          zAng = Lerp(125.0f, 0.0f, k);
          xAng = Lerp(30.0f, 0.0f, k);
        }
      }
      rlTranslatef(0.04f, -0.04f, 0.0f);
      rlRotatef(zAng, 0.0f, 0.0f, 1.0f);
      rlRotatef(xAng, 1.0f, 0.0f, 0.0f);
      rlRotatef(-18.0f, 1.0f, 0.0f, 0.0f);  // idle tilt: blade up and forward
      rlScalef(0.7f, 0.7f, 0.7f);           // keep the blade from filling the view
      DrawVmForearm(sleeve);
      DrawCube({0.0f, 0.30f, 0.0f}, 0.075f, 0.60f, 0.035f, steel);
      DrawCube({0.0f, 0.62f, 0.0f}, 0.040f, 0.09f, 0.030f, steelLight);  // tip
      DrawCube({0.0f, 0.02f, 0.0f}, 0.220f, 0.05f, 0.060f, gold);        // guard
      DrawCube({0.0f, -0.07f, 0.0f}, 0.050f, 0.14f, 0.050f, wood);       // grip
      DrawVmHand(skin);
      break;
    }
    case ItemPistol: {  // ---------------------------------------------------- pistol
      // Recoil kicks back (+Z) and up, then settles.
      float kick = 0.0f;
      if (s.actionT >= 0.0f)
        kick = (act < 0.12f) ? (act / 0.12f) : (1.0f - (act - 0.12f) / 0.88f);
      rlTranslatef(0.0f, 0.0f, 0.06f * kick);
      rlRotatef(14.0f * kick, 1.0f, 0.0f, 0.0f);
      DrawVmForearm(sleeve);
      DrawCube({0.0f, 0.000f, -0.10f}, 0.090f, 0.10f, 0.34f, gunDark);   // frame
      DrawCube({0.0f, 0.055f, -0.10f}, 0.075f, 0.04f, 0.36f, gunLight);  // slide
      DrawCube({0.0f, 0.085f, -0.26f}, 0.020f, 0.02f, 0.03f, lightGrey); // sight
      DrawCube({0.0f, -0.11f, 0.02f}, 0.080f, 0.17f, 0.10f, gunDark);    // grip
      if (s.muzzleFlash) {
        DrawCube({0.000f, 0.01f, -0.32f}, 0.10f, 0.10f, 0.10f, YELLOW);
        DrawCube({0.000f, 0.01f, -0.38f}, 0.06f, 0.06f, 0.09f, WHITE);
        DrawCube({0.075f, 0.01f, -0.32f}, 0.05f, 0.05f, 0.05f, GOLD);
        DrawCube({-0.075f, 0.01f, -0.32f}, 0.05f, 0.05f, 0.05f, GOLD);
      }
      DrawVmHand(skin);
      break;
    }
    case ItemGrenade:
    case ItemShockBomb:
    case ItemSnowball:
    case ItemWarpOrb: {  // ------------------------------------------------ throwables
      // Arm pulls back, then throws forward and up. The ball leaves the hand at t > 0.4.
      float zBack = 0.0f;
      float yOff = 0.0f;
      float rot = 0.0f;
      if (s.actionT >= 0.0f) {
        if (act < 0.40f) {
          const float k = Smooth(act / 0.40f);
          zBack = 0.10f * k;
          yOff = -0.06f * k;
          rot = 22.0f * k;
        } else {
          const float k = Smooth((act - 0.40f) / 0.60f);
          zBack = Lerp(0.10f, -0.22f, k);
          yOff = Lerp(-0.06f, 0.18f, k);
          rot = Lerp(22.0f, -45.0f, k);
        }
      }
      rlTranslatef(0.0f, yOff, zBack);
      rlRotatef(rot, 1.0f, 0.0f, 0.0f);
      if (!(s.actionT > 0.40f)) {
        rlPushMatrix();
        rlTranslatef(0.0f, 0.03f, 0.0f);
        DrawThrowable(s.held, s.held == ItemGrenade ? 0.075f : 0.085f);
        rlPopMatrix();
      }
      DrawVmForearm(sleeve);
      DrawVmHand(skin);
      break;
    }
    case ItemKnockStick: {  // --------------------------------------------- knock stick
      // Wide horizontal swing from right to left, then back.
      float yAng = 0.0f;
      if (s.actionT >= 0.0f) {
        if (act < 0.15f) yAng = Lerp(0.0f, -25.0f, Smooth(act / 0.15f));
        else if (act < 0.50f) yAng = Lerp(-25.0f, 95.0f, Smooth((act - 0.15f) / 0.35f));
        else yAng = Lerp(95.0f, 0.0f, Smooth((act - 0.50f) / 0.50f));
      }
      rlTranslatef(0.04f, -0.04f, 0.0f);
      rlRotatef(yAng, 0.0f, 1.0f, 0.0f);
      rlRotatef(-35.0f, 1.0f, 0.0f, 0.0f);  // stick points forward and up
      rlScalef(0.7f, 0.7f, 0.7f);
      DrawVmForearm(sleeve);
      const Color fluff{250, 236, 150, 255};
      DrawCube({0.0f, 0.32f, 0.0f}, 0.05f, 0.75f, 0.05f, wood);
      DrawCube({0.0f, 0.73f, 0.0f}, 0.14f, 0.12f, 0.14f, fluff);
      DrawCube({0.03f, 0.78f, 0.02f}, 0.10f, 0.10f, 0.10f, fluff);
      DrawCube({-0.03f, 0.70f, -0.03f}, 0.09f, 0.09f, 0.09f, fluff);
      DrawVmHand(skin);
      break;
    }
    case ItemApple:
    case ItemMedkit:
    case ItemSpeedPotion:
    case ItemJumpPotion:
    case ItemFeatherPotion:
    case ItemShieldPotion:
    case ItemStrengthPotion: {  // ---------------------------------------- eat / drink
      const float k = (s.actionT >= 0.0f) ? std::sin(act * kPi) : 0.0f;
      rlTranslatef(-0.28f * k, 0.16f * k, 0.28f * k);  // toward the mouth
      if (IsPotion(s.held)) rlRotatef(70.0f * k, 0.0f, 0.0f, 1.0f);
      else if (s.held == ItemMedkit) rlRotatef(-20.0f * k, 1.0f, 0.0f, 0.0f);
      DrawVmForearm(sleeve);
      rlPushMatrix();
      rlTranslatef(-0.01f, 0.05f, -0.03f);
      rlScalef(0.62f, 0.62f, 0.62f);  // hand-sized, not filling the view
      if (s.held == ItemApple) DrawApple();
      else if (s.held == ItemMedkit) DrawMedkit();
      else DrawPotion(s.held);
      rlPopMatrix();
      DrawVmHand(skin);
      break;
    }
    case ItemShovel: {  // ------------------------------------------------ shovel
      // Dig: a quick stab forward and down, then back.
      const float k = (s.actionT >= 0.0f) ? std::sin(act * kPi) : 0.0f;
      rlTranslatef(0.0f, -0.06f * k, -0.14f * k);
      rlRotatef(-35.0f * k, 1.0f, 0.0f, 0.0f);
      rlTranslatef(0.02f, -0.08f, 0.0f);
      rlRotatef(-55.0f, 1.0f, 0.0f, 0.0f);  // blade forward, pointing away from the camera
      rlScalef(0.5f, 0.5f, 0.5f);
      DrawVmForearm(sleeve);
      DrawShovel();
      DrawVmHand(skin);
      break;
    }
    case ItemBow: {  // ---------------------------------------------------- bow
      const float k = (s.actionT >= 0.0f) ? (act < 0.2f ? act / 0.2f : 1.0f - (act - 0.2f) / 0.8f) : 0.0f;
      rlTranslatef(-0.02f, 0.02f, 0.05f * k);
      rlRotatef(-8.0f, 0.0f, 0.0f, 1.0f);
      rlScalef(0.6f, 0.6f, 0.6f);
      DrawBow(!(s.actionT >= 0.0f && act < 0.6f));  // arrow gone right after the shot
      DrawVmHand(skin);
      break;
    }
    case ItemNone: {  // -------------------------------------------------- fist
      const float jab = (s.actionT >= 0.0f) ? std::sin(act * kPi) : 0.0f;
      rlTranslatef(-0.08f, 0.06f, -0.22f * jab);
      rlRotatef(-25.0f, 1.0f, 0.0f, 0.0f);
      DrawVmForearm(sleeve);
      DrawVmHand(skin);
      break;
    }
    case ItemGustCannon:
    case ItemBubbleCannon:
    case ItemGravityGun: {  // --------------------------------------------- blasters: kick back on use
      const float kick = (s.actionT >= 0.0f) ? (act < 0.12f ? act / 0.12f : 1.0f - (act - 0.12f) / 0.88f) : 0.0f;
      rlTranslatef(-0.02f, 0.02f, 0.09f * kick);
      rlRotatef(10.0f * kick, 1.0f, 0.0f, 0.0f);
      rlRotatef(-4.0f, 0.0f, 1.0f, 0.0f);
      DrawVmForearm(sleeve);
      rlPushMatrix();
      rlTranslatef(-0.02f, 0.08f, -0.18f);
      rlRotatef(24.0f, 0.0f, 1.0f, 0.0f);   // barrel points a little inward: the side panels and rings show
      rlRotatef(-6.0f, 0.0f, 0.0f, 1.0f);
      rlScalef(0.5f, 0.5f, 0.5f);
      DrawPhysicsItem(s.held, s.time, s.grabbed);
      rlPopMatrix();
      DrawVmHand(skin);
      break;
    }
    case ItemPogo: {  // ----------------------------------------------------- pogo: handle low in view, bouncing
      rlTranslatef(-0.30f, -0.17f + 0.03f * std::sin(s.time * 8.0f), -0.30f);  // handle low in the middle
      rlRotatef(-25.0f, 1.0f, 0.0f, 0.0f);
      rlScalef(0.5f, 0.5f, 0.5f);
      DrawPhysicsItem(ItemPogo, s.time, 0);
      break;
    }
    case ItemTowerCharge:
    case ItemSlimeBall:
    case ItemAirbag:
    case ItemGravityOrb:
    case ItemReinforced:
    case ItemAnchor: {  // ------------------------------------------------- hand-held things (throw / place)
      float zBack = 0.0f, yOff = 0.0f;
      if (s.actionT >= 0.0f) {
        const float k = std::sin(act * kPi);
        zBack = -0.15f * k;
        yOff = 0.08f * k;
      }
      rlTranslatef(0.0f, yOff, zBack);
      DrawVmForearm(sleeve);
      if (!(s.actionT > 0.35f && s.actionT < 0.9f && s.held != ItemReinforced && s.held != ItemAnchor && s.held != ItemAirbag)) {
        rlPushMatrix();
        rlTranslatef(-0.01f, 0.06f, -0.08f);
        rlScalef(0.5f, 0.5f, 0.5f);
        DrawPhysicsItem(s.held, s.time, 0);
        rlPopMatrix();
      }
      DrawVmHand(skin);
      break;
    }
    case ItemBlocks:
    default: {  // ---------------------------------------------------- block
      const float push = (s.actionT >= 0.0f) ? std::sin(act * kPi) : 0.0f;
      rlTranslatef(0.02f, -0.02f, -0.12f * push);
      rlRotatef(12.0f, 0.0f, 1.0f, 0.0f);
      rlScalef(0.75f, 0.75f, 0.75f);
      DrawVmForearm(sleeve);
      DrawCube({0.0f, 0.02f, -0.07f}, 0.18f, 0.18f, 0.18f, blockColor);
      DrawCubeWires({0.0f, 0.02f, -0.07f}, 0.185f, 0.185f, 0.185f, blockDark);
      DrawVmHand(skin);
      break;
    }
  }
  SetItemSkin(0, 0);

  rlPopMatrix();
}

// ---------------------------------------------------------------------------
// Thrown items in the world
// ---------------------------------------------------------------------------
void DrawItemModel(int item, float t) { DrawPhysicsItem(item, t, 0); }

void DrawProjectileWorld(int kind, Vector3 pos, float t, int block) {
  rlPushMatrix();
  rlTranslatef(pos.x, pos.y, pos.z);
  switch (kind) {
    case ItemSlimeBall:
      rlScalef(1.4f, 1.4f, 1.4f);
      DrawPhysicsItem(ItemSlimeBall, t, 0);
      break;
    case ItemGravityOrb:
      rlScalef(1.6f, 1.6f, 1.6f);
      DrawPhysicsItem(ItemGravityOrb, t, 0);
      break;
    case ItemTowerCharge:  // planted charge: blinks faster toward the end of its 3 s fuse
      rlScalef(1.6f, 1.6f, 1.6f);
      DrawPhysicsItem(ItemTowerCharge, t * (1.0f + t), 0);
      break;
    case ItemGravityGun: {  // a launched block (or orb debris), tumbling
      const Color bc = block == 12 ? Color{150, 150, 160, 255} : block == 13 ? Color{120, 130, 140, 255}
                                                                           : Color{196, 140, 82, 255};
      rlRotatef(t * 300.0f, 0.4f, 1.0f, 0.2f);
      DrawCube({0, 0, 0}, 0.9f, 0.9f, 0.9f, bc);
      DrawCubeWires({0, 0, 0}, 0.91f, 0.91f, 0.91f, Color{90, 60, 40, 255});
      break;
    }
    case ItemGrenade: {
      // Fuse blinks faster as it burns: 0.40 s period at t = 0 down to 0.10 s at t = 2.2.
      const float period = Lerp(0.40f, 0.10f, Clamp01(t / 2.2f));
      const bool lightOn = std::fmod(t, period) < period * 0.5f;
      rlRotatef(t * 220.0f, 0.0f, 1.0f, 0.0f);
      rlRotatef(t * 150.0f, 1.0f, 0.0f, 0.0f);
      DrawSphereEx({0.0f, 0.0f, 0.0f}, 0.13f, 6, 6, Color{52, 84, 42, 255});
      DrawCube({0.0f, 0.13f, 0.0f}, 0.08f, 0.05f, 0.08f, Color{120, 122, 126, 255});
      DrawCube({0.0f, 0.165f, 0.0f}, 0.03f, 0.04f, 0.03f, Color{82, 84, 88, 255});
      if (lightOn) {
        const Color hot = (t > 1.2f) ? Color{255, 232, 96, 255} : Color{255, 84, 40, 255};
        DrawSphereEx({0.0f, 0.19f, 0.0f}, 0.035f, 6, 6, hot);
      }
      break;
    }
    case ItemShockBomb: {
      const float pulse = 0.5f + 0.5f * std::sin(t * 20.0f);
      rlRotatef(t * 300.0f, 0.0f, 1.0f, 0.0f);
      DrawSphereEx({0.0f, 0.0f, 0.0f}, 0.14f, 7, 7, Color{70, 170, 255, 255});
      const float shell = 0.34f + 0.08f * pulse;
      DrawCubeWires({0.0f, 0.0f, 0.0f}, shell, shell, shell, Color{170, 240, 255, 255});
      break;
    }
    case ItemSnowball:
      DrawSphereEx({0.0f, 0.0f, 0.0f}, 0.10f, 7, 7, Color{240, 248, 255, 255});
      break;
    case ItemBow:  // arrow: a long thin stick (direction is not known here, so it spins slowly)
      rlRotatef(t * 60.0f, 0.0f, 1.0f, 0.0f);
      DrawCube({0.0f, 0.0f, 0.0f}, 0.04f, 0.04f, 0.55f, Color{200, 170, 120, 255});
      DrawCube({0.0f, 0.0f, -0.29f}, 0.07f, 0.07f, 0.07f, Color{170, 175, 185, 255});
      DrawCube({0.0f, 0.0f, 0.25f}, 0.10f, 0.02f, 0.08f, Color{230, 60, 50, 255});
      break;
    case ItemWarpOrb:
      DrawSphereEx({0.0f, 0.0f, 0.0f}, 0.12f, 7, 7, Color{170, 80, 230, 255});
      for (int i = 0; i < 3; ++i) {
        const float a = t * 8.0f + float(i) * (2.0f * kPi / 3.0f);
        DrawCube({std::cos(a) * 0.25f, std::sin(a * 0.5f) * 0.08f, std::sin(a) * 0.25f}, 0.06f, 0.06f, 0.06f,
                 Color{255, 120, 255, 255});
      }
      break;
    default:
      DrawCube({0.0f, 0.0f, 0.0f}, 0.15f, 0.15f, 0.15f, GRAY);
      break;
  }
  rlPopMatrix();
}

}  // namespace bf::gfx

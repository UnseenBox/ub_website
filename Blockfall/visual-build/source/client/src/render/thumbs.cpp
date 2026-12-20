// Small pictures of the shop items and character parts for the page menus: the real 3D models, rendered once into an
// off-screen texture and handed to the page as RGBA pixels (window.bfThumb). Nothing here touches the game itself.
#include <emscripten.h>
#include <cmath>
#include "cosmetics_draw.h"
#include "models.h"
#include "raylib.h"
#include "rlgl.h"

namespace {

constexpr int kSize = 384;      // rendered large, the page shrinks it: cheap anti-aliasing
constexpr float kPi = 3.14159265f;
RenderTexture2D g_rt{};

EM_JS(void, js_thumb, (const char* key, const unsigned char* px, int n), {
  if (window.bfThumb) window.bfThumb(UTF8ToString(key), new Uint8ClampedArray(HEAPU8.subarray(px, px + n * n * 4)), n);
});

struct Shot { Vector3 from, at; float fov; };

void Cube(float x, float y, float z, float s, Color c) { DrawCube({x, y, z}, s, s, s, c); }

// Still version of the trail particles (the live ones are drawn by ClientGame::EmitCosmeticParticles).
void DrawTrail(int id) {
  for (int i = 0; i < 26; ++i) {
    const float u = float(i) / 25.0f;
    const float a = std::sin(i * 12.9898f) * 43758.5453f, r = a - std::floor(a);
    const float b = std::sin(i * 78.233f) * 12543.123f, q = b - std::floor(b);
    const float x = 0.25f + u * 1.5f;
    switch (id) {
      case 1: Cube(x, 0.15f + r * 1.3f, 0.25f * (q - 0.5f), 0.05f + 0.09f * q, Color{255, 220, 90, 255}); break;
      case 2: DrawSphereEx({x, 0.15f + r * 1.5f, 0.3f * (q - 0.5f)}, 0.05f + 0.1f * q, 8, 10, Color{170, 225, 255, 255}); break;
      case 3: {
        const float h = (1.0f - u) * 0.55f * (0.5f + q);
        DrawCube({x, 0.1f + h * 0.5f, 0.2f * (r - 0.5f)}, 0.16f, 0.12f + h, 0.16f, Color{255, 130, 30, 255});
        DrawCube({x, 0.08f + h * 0.25f, 0.2f * (r - 0.5f) - 0.06f}, 0.1f, 0.06f + h * 0.5f, 0.12f, Color{255, 230, 90, 255});
        break;
      }
      case 4: for (int k = 0; k < 6; ++k)
                DrawCube({x, 0.55f + k * 0.11f + 0.08f * std::sin(u * 7.0f), 0}, 0.08f, 0.11f, 0.06f, bf::gfx::Hue(0.83f - k * 0.16f));
              break;
      default: break;
    }
  }
  if (id == 5) {   // lightning: zigzag bolts around the body
    for (int k = 0; k < 6; ++k) {
      const float a = k * kPi / 3.0f + 0.4f;
      Vector3 p{std::cos(a) * 0.62f, 1.9f, std::sin(a) * 0.3f - 0.25f};
      for (int s = 0; s < 6; ++s) {
        Vector3 q{p.x + ((s + k) % 2 ? 0.16f : -0.16f), p.y - 0.31f, p.z};
        DrawCylinderEx(p, q, 0.035f, 0.035f, 5, s % 2 ? Color{255, 240, 120, 255} : Color{150, 220, 255, 255});
        p = q;
      }
    }
  }
}

}  // namespace

// cat 0..6: shop category (CosCat) and item id. cat 100 + LookPart: character option `id` of that part.
// cat 200: the character's own head (player card). look = the 7 base parts + 7 shop ids, two hex digits each.
extern "C" EMSCRIPTEN_KEEPALIVE void bf_thumb(const char* key, int cat, int id, const char* lookHex) {
  using namespace bf;
  int v[LookPartCount] = {0, 1, 1, 0, 0, 0, 0};
  for (int i = 0; lookHex && i < LookPartCount && lookHex[i * 2] && lookHex[i * 2 + 1]; ++i) {
    auto d = [](char c) { return c <= '9' ? c - '0' : c - 'a' + 10; };
    v[i] = d(lookHex[i * 2]) * 16 + d(lookHex[i * 2 + 1]);
  }
  gfx::HumanoidPose p;
  p.time = 1.3f;
  Shot s{{0.55f, 1.25f, -3.2f}, {0, 0.95f, 0}, 38};        // whole body, seen from the front (faces -Z)
  const Shot head{{0.45f, 1.68f, -1.45f}, {0.02f, 1.56f, 0}, 33};
  if (cat >= 0 && cat < CosCatCount) {
    for (int c = 0; c < CosCatCount; ++c) v[kLookBaseParts + c] = 0;
    if (cat != CosSkin) v[LookHat] = 0;
    v[kLookBaseParts + cat] = id;
    if (cat == CosHat) s = {{0.5f, 1.9f, -1.9f}, {0.02f, 1.72f, 0}, 34};
    if (cat == CosFace) s = head;
    if (cat == CosBack) s = {{1.1f, 1.6f, 2.7f}, {0, 1.1f, 0.1f}, 38};
    if (cat == CosTrail) {
      s = {{0.5f, 1.2f, -3.6f}, {id == 5 ? 0.0f : 0.55f, 0.95f, 0}, 38};
      if (id != 5) { p.yaw = kPi * 0.36f; p.walkAmount = 1; p.walkPhase = 1.2f; }
    }
  } else if (cat >= 100 && cat < 100 + kLookBaseParts) {
    for (int c = 0; c < CosCatCount; ++c) v[kLookBaseParts + c] = 0;
    const int part = cat - 100;
    v[part] = id;
    if (part == LookBody || part == LookHair || part == LookSkin) s = head;
    if (part == LookHat) s = {{0.5f, 1.85f, -1.8f}, {0.02f, 1.7f, 0}, 32};
    if (part == LookSkin || part == LookBody) v[LookHat] = 0;
    if (part == LookHair) v[LookHat] = 0;
    if (part == LookShirt) s = {{0.45f, 1.2f, -2.0f}, {0, 1.1f, 0}, 36};
    if (part == LookPants) s = {{0.45f, 0.7f, -2.0f}, {0, 0.5f, 0}, 36};
    if (part == LookShoes) s = {{0.6f, 0.6f, -1.3f}, {0, 0.12f, 0}, 38};
  } else {
    s = head;
  }
  p.look = SanitizeLook(v, LookPartCount);

  if (g_rt.id == 0) g_rt = LoadRenderTexture(kSize, kSize);
  if (g_rt.id == 0) return;
  BeginTextureMode(g_rt);
  ClearBackground(BLANK);
  Camera3D cam{};
  cam.position = s.from;
  cam.target = s.at;
  cam.up = {0, 1, 0};
  cam.fovy = s.fov;
  cam.projection = CAMERA_PERSPECTIVE;
  if (cat == CosWeapon) {
    cam.position = {0.95f, 0.5f, -0.35f};
    cam.target = {0, 0.0f, -0.12f};
    cam.fovy = 34;
  } else if (cat == CosTomb) {
    cam.position = {1.1f, 1.35f, -2.7f};
    cam.target = {0, 0.6f, 0};
    cam.fovy = 40;
  }
  rlSetClipPlanes(0.2, 40.0);
  BeginMode3D(cam);
  if (cat == CosWeapon) {
    gfx::SetItemSkin(id, p.time);
    gfx::DrawItemModel(ItemGustCannon, p.time);
    gfx::SetItemSkin(0, 0);
  } else if (cat == CosTomb) {
    gfx::DrawTombstone(id, {0, 0, 0}, 0, 3.0f, 12.0f);
  } else {
    gfx::DrawHumanoid(p);
    if (cat == CosTrail) DrawTrail(id);
  }
  EndMode3D();
  EndTextureMode();
  rlSetClipPlanes(0.05, 600.0);
  Image img = LoadImageFromTexture(g_rt.texture);
  if (img.data) js_thumb(key, static_cast<const unsigned char*>(img.data), kSize);
  UnloadImage(img);
}

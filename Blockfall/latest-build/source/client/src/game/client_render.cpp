// Per-frame update order and all drawing: sky, world, players, effects, view model, HUD.
#include <GLES2/gl2.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <vector>
#include "client_game.h"
#include "platform/browser.h"
#include "render/models.h"
#include "render/cosmetics_draw.h"
#include "rlgl.h"
#include "ui/font.h"

namespace bf {

namespace {
Vector3 RV(const V3& v) { return {v.x, v.y, v.z}; }

struct Cloud { float x, y, z, w, d; };

// Sky palette (golden hour). The world fog uses the horizon color so far blocks melt into the sky.
constexpr Color kZenith{56, 104, 196, 255};
constexpr Color kHorizon{246, 208, 178, 255};
constexpr Color kSeaTop{232, 212, 206, 255};     // the cloud sea under the island
constexpr Color kSeaBottom{132, 136, 190, 255};
constexpr float kFogNear = 55.0f, kFogFar = 175.0f;
const V3 kSunDir = Norm(V3{0.62f, 0.30f, -0.72f});

Color Mix(Color a, Color b, float t) {
  t = std::clamp(t, 0.0f, 1.0f);
  return Color{(unsigned char)(a.r + (b.r - a.r) * t), (unsigned char)(a.g + (b.g - a.g) * t),
               (unsigned char)(a.b + (b.b - a.b) * t), (unsigned char)(a.a + (b.a - a.a) * t)};
}
float FogAt(const Vector3& cam, float x, float y, float z) {
  float dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  float f = std::clamp((std::sqrt(dx * dx + dy * dy + dz * dz) - kFogNear) / (kFogFar - kFogNear), 0.0f, 1.0f);
  return f * f * (3 - 2 * f);
}

// Screen-space sky: a gradient that follows the horizon line of the camera, the sun with a glow.
void DrawSky(const Camera3D& cam, int sw, int sh) {
  ClearBackground(kZenith);
  V3 eye{cam.position.x, cam.position.y, cam.position.z};
  V3 fwd = V3{cam.target.x, cam.target.y, cam.target.z} - eye;
  V3 flat = Norm(V3{fwd.x, 0, fwd.z});
  if (Len(V3{fwd.x, 0, fwd.z}) < 1e-4f) flat = {0, 0, -1};
  Vector2 hz = GetWorldToScreen(RV(eye + flat * 1000.0f), cam);
  int hy = int(hz.y);
  int up = int(sh * 0.85f);
  DrawRectangleGradientV(0, hy - up, sw, up, kZenith, kHorizon);
  DrawRectangleGradientV(0, hy, sw, int(sh * 0.35f), kHorizon, kSeaTop);
  if (hy + int(sh * 0.35f) < sh)
    DrawRectangleGradientV(0, hy + int(sh * 0.35f), sw, sh, kSeaTop, kSeaBottom);
  if (Dot(Norm(fwd), kSunDir) > 0.15f) {
    Vector2 s = GetWorldToScreen(RV(eye + kSunDir * 500.0f), cam);
    float k = sh / 720.0f;
    DrawCircleGradient(int(s.x), int(s.y), 190 * k, Color{255, 236, 190, 120}, Color{255, 220, 170, 0});
    DrawCircleGradient(int(s.x), int(s.y), 60 * k, Color{255, 246, 220, 220}, Color{255, 236, 190, 0});
    DrawCircle(int(s.x), int(s.y), 24 * k, Color{255, 250, 236, 255});
  }
}

// Flat translucent disc (gas surface) with an opaque middle and a soft fading rim; visible from both sides.
void DrawSoftDisc(float y, float inner, float outer, Color c) {
  const int n = 48;
  Color edge = c;
  edge.a = 0;
  rlDisableBackfaceCulling();
  rlBegin(RL_TRIANGLES);
  for (int i = 0; i < n; ++i) {
    float a0 = 2 * kPi * i / n, a1 = 2 * kPi * (i + 1) / n;
    float c0 = std::cos(a0), s0 = std::sin(a0), c1 = std::cos(a1), s1 = std::sin(a1);
    rlColor4ub(c.r, c.g, c.b, c.a);
    rlVertex3f(0, y, 0); rlVertex3f(c1 * inner, y, s1 * inner); rlVertex3f(c0 * inner, y, s0 * inner);
    rlVertex3f(c0 * inner, y, s0 * inner); rlVertex3f(c1 * inner, y, s1 * inner);
    rlColor4ub(edge.r, edge.g, edge.b, 0);
    rlVertex3f(c1 * outer, y, s1 * outer);
    rlColor4ub(c.r, c.g, c.b, c.a);
    rlVertex3f(c0 * inner, y, s0 * inner);
    rlColor4ub(edge.r, edge.g, edge.b, 0);
    rlVertex3f(c1 * outer, y, s1 * outer); rlVertex3f(c0 * outer, y, s0 * outer);
  }
  rlEnd();
  rlDrawRenderBatchActive();
  rlEnableBackfaceCulling();
}

struct SeaPuff { float x, y, z, w, h, d; };
// The cloud sea far below the island (deterministic positions).
const std::vector<SeaPuff>& SeaPuffs() {
  static std::vector<SeaPuff> v;
  if (v.empty()) {
    unsigned h = 12345u;
    auto rnd = [&]() { h = h * 1664525u + 1013904223u; return float((h >> 8) % 10000) / 10000.0f; };
    for (int i = 0; i < 70; ++i) {
      float a = rnd() * 2 * kPi, r = 10.0f + rnd() * 150.0f;
      v.push_back({std::cos(a) * r, -30.0f - rnd() * 8.0f, std::sin(a) * r, 16 + rnd() * 22, 3 + rnd() * 3, 12 + rnd() * 16});
    }
  }
  return v;
}
const Cloud kClouds[] = {
    {-60, 44, -30, 9, 6},  {-20, 47, 40, 12, 7}, {30, 45, -55, 10, 8}, {55, 48, 20, 8, 5},  {0, 50, -10, 14, 9},
    {-45, 46, 60, 9, 6},   {70, 44, -40, 11, 7}, {-75, 49, 5, 10, 6},  {15, 47, 65, 9, 7},  {40, 52, 30, 12, 8},
    {-35, 51, -45, 14, 9}, {-5, 53, 10, 10, 7},  {65, 50, -70, 9, 6},  {-70, 52, 35, 11, 8}};
}  // namespace

void ClientGame::Frame(float dt) {
  dt = std::min(dt, 0.1f);
  fps_ = GetFPS();
  {
    std::string name;
    Look look;
    if (platform::TakeProfile(name, look)) {
      myName_ = name;
      myLook_ = look;
      if (myId_ >= 0) meta_[myId_] = PlayerMeta{myName_, myLook_, false};
    }
    platform::PlayRequest req;
    if (platform::TakePlayRequest(req)) StartPlay(req);
    if (platform::TakeLeaveRequest()) LeaveRoom();
  }

  PumpNetwork();
  HandleInput(dt);
  UpdateTutorial(dt);

  if (phase_ == Phase::Playing) {
    for (auto& b : buffLeft_) b = std::max(0.0f, b - dt);
    nextItemIn_ = std::max(0.0f, nextItemIn_ - dt);
    roundTimeLeft_ = std::max(0.0f, roundTimeLeft_ - dt);
    if (gasNextRise_ > 0) gasNextRise_ = std::max(0.0f, gasNextRise_ - dt);  // < 0: the gas stopped rising
    if (gasActive_) {  // smooth the drawn gas surface toward the server level
      float rate = kGasStep / kGasRiseTime * 1.5f;
      if (gasShown_ < gasLevel_) gasShown_ = std::min(gasLevel_, gasShown_ + rate * dt);
      else gasShown_ = std::max(gasLevel_, gasShown_ - rate * dt);
    }
    // countdown beeps
    if (roundState_ == int(proto::RoundState::Countdown)) {
      int n = int(std::ceil(roundTimeLeft_));
      if (n != lastCountdown_ && n >= 1 && n <= 3) Sfx(SfxCountdown);
      lastCountdown_ = n;
    } else {
      lastCountdown_ = 0;
    }
    if (alive_) {
      stepAccum_ += dt;
      int steps = 0;
      while (stepAccum_ >= kTickDt && steps < 8) {
        FixedStep();
        stepAccum_ -= kTickDt;
        ++steps;
      }
      if (stepAccum_ > kTickDt) stepAccum_ = 0;  // frame hitch: drop the backlog instead of spiralling
    }
    smoothOffset_ *= std::exp(-12.0f * dt);
    InterpolateRemotes(dt);
    UpdateBuildTarget();

    double now = GetTime();
    if (now - lastPingSent_ > 1.0) {
      lastPingSent_ = now;
      net_.Send(proto::Encode(proto::Ping{platform::NowMs()}));
    }
    if (now - bwTime_ >= 1.0) {
      kbIn_ = float(net_.BytesIn() - bwIn0_) / 1024.0f / float(now - bwTime_);
      kbOut_ = float(net_.BytesOut() - bwOut0_) / 1024.0f / float(now - bwTime_);
      bwIn0_ = net_.BytesIn();
      bwOut0_ = net_.BytesOut();
      bwTime_ = now;
    }
  }

  damageFlash_ = std::max(0.0f, damageFlash_ - dt * 2.0f);
  healFlash_ = std::max(0.0f, healFlash_ - dt * 1.5f);
  damageDirT_ = std::max(0.0f, damageDirT_ - dt * 0.8f);
  hitMarker_ = std::max(0.0f, hitMarker_ - dt * 3.0f);
  shake_ = std::max(0.0f, shake_ - dt * 2.5f);
  for (int i = 0; i < feedCount_; ++i) feed_[i].age += dt;
  while (feedCount_ > 0 && feed_[0].age > 5.0f) {
    for (int i = 1; i < feedCount_; ++i) feed_[i - 1] = feed_[i];
    --feedCount_;
  }
  fx_.Update(dt);
  mesh_.Update(world_, 6);
  Render(dt);
}

void ClientGame::Render(float /*dt*/) {
  const int sw = GetScreenWidth(), sh = GetScreenHeight();
  Camera3D cam{};
  cam.up = {0, 1, 0};
  cam.fovy = 75;
  cam.projection = CAMERA_PERSPECTIVE;
  if (phase_ == Phase::Playing) {
    V3 eye = alive_ ? EyePos() : specPos_;
    if (shake_ > 0) {
      float t = float(GetTime()) * 40.0f;
      eye += V3{std::sin(t) * 0.06f, std::cos(t * 1.3f) * 0.06f, std::sin(t * 0.7f) * 0.06f} * shake_;
    }
    V3 dir = DirFromYawPitch(yaw_, pitch_);
    cam.position = RV(eye);
    cam.target = RV(eye + dir);
    if (Showcase()) UpdateShowcaseCamera(GetFrameTime(), cam);
  } else {
    // main menu: my character on top of pillar 0, the arena far below; the menu panel is on the left,
    // so the camera is shifted to put the character in the right part of the screen
    V3 feet = World::SpawnPoint(0);
    float yawC = World::YawToCenter(feet);
    V3 fwd = ForwardFlat(yawC), right = RightFlat(yawC);
    float aspect = float(sw) / float(std::max(1, sh));
    float shift = aspect > 1.25f ? 1.3f : (aspect > 0.9f ? 0.9f : 0.0f);
    // the camera stands outside the pillar circle and looks in: the island and the far pillars are the backdrop
    V3 eye = feet - fwd * 7.0f + V3{0, 3.4f, 0} - right * shift;  // -right moves the character to screen right
    V3 tgt = feet + V3{0, 0.9f, 0} - right * shift;
    cam.position = RV(eye);
    cam.target = RV(tgt);
    cam.fovy = 36;
  }

  BeginDrawing();
  DrawSky(cam, sw, sh);
  rlSetClipPlanes(0.05, 600.0);  // deeper near plane than raylib's 0.01: far block faces no longer z-fight
  BeginMode3D(cam);
  DrawScene(cam);
  EndMode3D();

  if (phase_ == Phase::Playing && alive_ && !Showcase()) DrawViewModelPass();
  if (phase_ != Phase::Playing) RenderMenu();

  // name tags + HP bars over remote players
  if (phase_ == Phase::Playing) {
    V3 eye{cam.position.x, cam.position.y, cam.position.z};
    V3 fwd = Norm(V3{cam.target.x, cam.target.y, cam.target.z} - eye);
    for (const auto& kv : remotes_) {
      const RemotePlayer& r = kv.second;
      if (!r.renderAlive) continue;
      V3 head = r.pos + V3{0, 2.15f, 0};
      V3 to = head - eye;
      float dist = Len(to);
      if (dist > 70 || Dot(to, fwd) <= 0.1f) continue;
      RayHit h = world_.Raycast(eye, Norm(to), dist);
      if (h.hit) continue;  // hidden behind blocks
      Vector2 s = GetWorldToScreen(RV(head), cam);
      const char* name = r.wins > 0 ? TextFormat("%s  *%d", NameOf(r.id), r.wins) : NameOf(r.id);
      float ts = std::clamp(sh / 720.0f, 0.8f, 1.6f);
      int fs = int(15 * ts), w = ui::FMeasure(name, float(fs));
      Color c = gfx::SlotColor(r.slot);
      DrawRectangleRounded({s.x - w / 2.0f - 5 * ts, s.y - fs - 8 * ts, float(w) + 10 * ts, fs + 5 * ts}, 0.5f, 6,
                           Fade(Color{16, 18, 36, 255}, 0.55f));
      ui::FText(name, s.x - w / 2.0f, s.y - fs - 6 * ts, float(fs), c);
      float bw = 44;
      DrawRectangle(int(s.x - bw / 2), int(s.y), int(bw), 6, Fade(BLACK, 0.6f));
      float f = std::clamp(r.hp / float(kMaxHealth), 0.0f, 1.0f);
      Color hc = f > 0.6f ? Color{80, 220, 90, 255} : (f > 0.3f ? Color{240, 200, 60, 255} : Color{230, 60, 50, 255});
      DrawRectangle(int(s.x - bw / 2 + 1), int(s.y + 1), int((bw - 2) * f), 4, hc);
    }
    DrawDropIcons(cam);
    fx_.Draw2D(cam);
  }

  if (phase_ == Phase::Playing && !Showcase()) {  // the start screen is HTML; no HUD behind it
    ui::HudData h;
    FillHud(h);
    ui::DrawHud(h);
  }
  EndDrawing();
}

void ClientGame::DrawScene(const Camera3D& cam) {
  SceneLook look;
  look.camPos = cam.position;
  look.fog = kHorizon;
  look.fogNear = kFogNear;
  look.fogFar = kFogFar;
  look.gasY = gasActive_ ? gasShown_ : -1000.0f;
  mesh_.Draw(look);
  double now = GetTime();

  // players
  for (const auto& kv : remotes_) {
    const RemotePlayer& r = kv.second;
    gfx::HumanoidPose p;
    p.feet = RV(r.pos);
    p.yaw = r.yaw;
    p.pitch = r.pitch;
    p.walkPhase = r.walkPhase;
    p.walkAmount = r.renderAlive ? r.walkAmount : 0;
    p.held = r.held;
    p.buffs = r.buffs;
    float at = float(now - r.actionStart) / 0.45f;
    p.actionT = at <= 1.0f ? at : -1;
    p.slot = r.slot;
    p.look = LookOf(r.id);
    p.hurtFlash = r.hurt;
    p.dead = !r.renderAlive;
    p.ragdoll = r.ragAmt;
    p.tumble = r.tumble;
    p.grabbed = r.grabbed;
    p.time = float(now) + float(r.id) * 0.37f;
    if (p.dead && r.pos.y < kVoidY + 2) continue;  // fell into the void
    gfx::DrawHumanoid(p);
    if (r.renderAlive) EmitCosmeticParticles(p.look, r.pos, std::max(p.walkAmount, Len(r.vel) > 4.0f ? 1.0f : 0.0f), false);
  }
  if (phase_ == Phase::Playing && alive_)
    EmitCosmeticParticles(myLook_, pred_.pos, (Len(V3{pred_.vel.x, 0, pred_.vel.z}) > 1.0f || !pred_.onGround) ? 1.0f : 0.0f, false);
  // elimination tombstones (no collision; they rise, stay kTombstoneLife seconds and sink)
  for (size_t i = 0; i < tombs_.size();) {
    float age = float(now - tombs_[i].born);
    if (age > kTombstoneLife) { tombs_.erase(tombs_.begin() + long(i)); continue; }
    gfx::DrawTombstone(tombs_[i].id, RV(tombs_[i].pos), tombs_[i].yaw, age, kTombstoneLife);
    ++i;
  }
  // showcase camera: my own (idle) character is visible too
  if (phase_ == Phase::Playing && alive_ && Showcase()) {
    gfx::HumanoidPose p;
    p.feet = RV(RenderFeet());
    p.yaw = yaw_;
    p.slot = mySlot_;
    p.look = myLook_;
    p.held = HeldItem();
    gfx::DrawHumanoid(p);
  }
  // main menu: my character, slowly turning, on pillar 0
  if (phase_ != Phase::Playing) {
    menuSpin_ += GetFrameTime() * 0.5f;
    V3 feet = World::SpawnPoint(0);
    gfx::HumanoidPose p;
    p.feet = RV(feet);
    p.yaw = World::YawToCenter(feet) + kPi + std::sin(menuSpin_) * 0.6f;  // faces the camera, turning a little
    p.pitch = 0.05f * std::sin(menuSpin_ * 1.7f);
    p.walkPhase = float(now) * 2.0f;
    p.walkAmount = 0.0f;
    p.slot = 0;
    p.look = myLook_;
    p.held = ItemShovel;
    p.time = float(now);
    // shop preview: wear the selected item; item skins show on a gust cannon, trails stream, tombstones rise beside
    int pc = -1, pid = 0;
    if (platform::TakePreview(pc, pid)) {
      p.look.part[kLookBaseParts + pc] = uint8_t(pid);
      if (pc == CosWeapon) p.held = ItemGustCannon;
      if (pc == CosBack) p.yaw = World::YawToCenter(feet) + kPi + float(now) * 1.2f;   // turn round to show the back
      if (pc == CosTrail) { p.walkAmount = 0.6f; EmitCosmeticParticles(p.look, feet, 1.0f, true); }
      if (pc == CosTomb) {
        // beside the character on the screen-right side, a little toward the camera
        V3 side = feet + RightFlat(World::YawToCenter(feet)) * 1.5f - ForwardFlat(World::YawToCenter(feet)) * 0.8f;
        gfx::DrawTombstone(pid, RV(side), World::YawToCenter(feet) + kPi, std::fmod(float(now), 4.5f), 4.5f);
      }
    }
    if (pc != CosTrail) EmitCosmeticParticles(p.look, feet, 0.0f, true);
    gfx::DrawHumanoid(p);
  }
  // thrown items (interpolated between the two latest server positions)
  double rt = now - clockOffset_ - 0.05;
  for (const auto& g : projViews_) {
    float t = g.tCur > g.tPrev ? float((rt - g.tPrev) / (g.tCur - g.tPrev)) : 1.0f;
    t = std::clamp(t, 0.0f, 1.5f);
    V3 p = g.prev + (g.cur - g.prev) * t;
    gfx::DrawProjectileWorld(g.kind, RV(p), float(now - g.born));
  }
  DrawPhysicsObjects(float(now));
  DrawDigCracks();

  // blob shadows under players and grenades (cheap fake shadows that help judge jumps over gaps)
  auto shadow = [&](const V3& p, float radius) {
    RayHit h = world_.Raycast(p + V3{0, 0.1f, 0}, {0, -1, 0}, 30);
    if (!h.hit) return;
    float gy = float(h.cell.y + 1) + 0.04f;
    float k = 1.0f - std::min(1.0f, (p.y - gy) / 12.0f);
    DrawCylinder({p.x, gy, p.z}, radius * (0.6f + 0.4f * k), radius * (0.6f + 0.4f * k), 0.01f, 10, Fade(BLACK, 0.35f * k));
  };
  for (const auto& kv : remotes_)
    if (kv.second.renderAlive) shadow(kv.second.pos, 0.42f);
  if (phase_ == Phase::Playing && alive_) shadow(RenderFeet(), 0.42f);
  for (const auto& g : projViews_) shadow(g.cur, 0.15f);

  // loot crates: dark plank outline, a floating gold marker and a faint beam so they are found from above
  for (int k = 0; k < kCrateCount; ++k) {
    int x, y, z;
    World::CrateCell(k, x, y, z);
    if (world_.Get(x, y, z) != CellCrate) continue;
    Vector3 c{x + 0.5f, y + 0.5f, z + 0.5f};
    DrawCubeWires(c, 1.005f, 1.005f, 1.005f, Color{80, 50, 20, 255});
    DrawCubeWires(c, 0.70f, 1.006f, 0.70f, Color{110, 70, 30, 255});
    float bob = 0.15f * std::sin(float(now) * 2.0f + float(k));
    rlPushMatrix();
    rlTranslatef(c.x, c.y + 1.4f + bob, c.z);
    rlRotatef(float(now) * 90.0f, 0, 1, 0);
    rlRotatef(45.0f, 1, 0, 1);
    DrawCube({0, 0, 0}, 0.35f, 0.35f, 0.35f, Color{255, 210, 70, 255});
    DrawCubeWires({0, 0, 0}, 0.36f, 0.36f, 0.36f, Color{140, 100, 20, 255});
    rlPopMatrix();
    DrawCube({c.x, c.y + 7.0f, c.z}, 0.14f, 12.0f, 0.14f, Color{255, 220, 90, 70});  // light beam
  }

  // shovel: outline the block that a left click digs (gold for a crate)
  if (alive_ && hasTarget_ && mineable_ && HeldItem() == ItemShovel) {
    bool crate = world_.Get(hitCell_.x, hitCell_.y, hitCell_.z) == CellCrate;
    DrawCubeWires({hitCell_.x + 0.5f, hitCell_.y + 0.5f, hitCell_.z + 0.5f}, 1.02f, 1.02f, 1.02f,
                  crate ? Color{255, 210, 70, 255} : WHITE);
  }

  // gravity gun: outline the block it would grab (only plain built blocks can be grabbed)
  if (alive_ && hasTarget_ && HeldItem() == ItemGravityGun && myGrab_ == 0 &&
      world_.Get(hitCell_.x, hitCell_.y, hitCell_.z) == CellBuilt && Len(V3{hitCell_.x + 0.5f, hitCell_.y + 0.5f, hitCell_.z + 0.5f} - EyePos()) < kGrabRange)
    DrawCubeWires({hitCell_.x + 0.5f, hitCell_.y + 0.5f, hitCell_.z + 0.5f}, 1.03f, 1.03f, 1.03f, Color{90, 200, 255, 255});
  // tower charge: where it sticks
  if (alive_ && hasTarget_ && HeldItem() == ItemTowerCharge)
    DrawCubeWires({hitCell_.x + 0.5f, hitCell_.y + 0.5f, hitCell_.z + 0.5f}, 1.03f, 1.03f, 1.03f, Color{255, 80, 60, 255});

  // build preview
  if (alive_ && hasTarget_ && PlacedCell(HeldItem()) != 0) {
    if (removable_) DrawCubeWires({hitCell_.x + 0.5f, hitCell_.y + 0.5f, hitCell_.z + 0.5f}, 1.01f, 1.01f, 1.01f, WHITE);
    Vector3 c{placeCell_.x + 0.5f, placeCell_.y + 0.5f, placeCell_.z + 0.5f};
    Color col = placeValid_ ? Color{80, 255, 120, 255} : Color{255, 70, 60, 255};
    DrawCube(c, 0.96f, 0.96f, 0.96f, Fade(col, 0.14f));  // smaller than a cell: no z-fight with its neighbours
    DrawCubeWires(c, 1.02f, 1.02f, 1.02f, col);
  }

  // clouds drifting slowly (transparent, drawn after opaque geometry)
  float drift = float(std::fmod(now * 0.6, 160.0));
  for (const auto& c : kClouds) {
    float x = std::fmod(c.x + drift + 80.0f, 160.0f) - 80.0f;
    Color col = Mix(Color{255, 250, 246, 200}, Color{kHorizon.r, kHorizon.g, kHorizon.b, 150}, FogAt(cam.position, x, c.y, c.z));
    DrawCube({x, c.y, c.z}, c.w, 1.2f, c.d, col);
    DrawCube({x + c.w * 0.15f, c.y + 0.9f, c.z - c.d * 0.1f}, c.w * 0.55f, 0.8f, c.d * 0.6f, col);
  }
  // the cloud sea far below: the island floats above it
  float seaDrift = float(std::fmod(now * 0.35, 320.0));
  for (const auto& p : SeaPuffs()) {
    float x = std::fmod(p.x + seaDrift + 160.0f, 320.0f) - 160.0f;
    Color col = Mix(Color{255, 244, 238, 235}, Color{kSeaTop.r, kSeaTop.g, kSeaTop.b, 235}, FogAt(cam.position, x, p.y, p.z));
    DrawCube({x, p.y, p.z}, p.w, p.h, p.d, col);
  }
  // toxic gas: a translucent green surface with drifting puffs (seen from above; inside it the HUD tints)
  if (gasActive_ && gasShown_ > -50) {
    float t = float(now);
    float gy = gasShown_;
    // never at a whole number: the gas rests at block heights and would z-fight with the block tops
    DrawSoftDisc(gy - 0.37f + 0.08f * std::sin(t * 0.9f), 44.0f, 70.0f, Color{60, 150, 40, 80});
    DrawSoftDisc(gy + 0.07f, 44.0f, 70.0f, Color{120, 226, 76, 105});
    for (int i = 0; i < 36; ++i) {
      float a = float(i) * 2.399f;                   // golden-angle spread
      float r = 6.0f + float((i * 37) % 50);
      float px = std::cos(a + t * 0.05f) * r, pz = std::sin(a + t * 0.05f) * r;
      float py = gy + 0.25f + 0.25f * std::sin(t * 1.3f + float(i));
      DrawCube({px, py, pz}, 3.0f, 0.5f, 3.0f, Color{140, 240, 90, 45});
    }
  }
  fx_.Draw3D();
}

// Main menu: my character on its pillar (the HTML menu sits on top of the canvas).
void ClientGame::RenderMenu() {
  // nothing 2D: the menu itself is HTML
}

void ClientGame::DrawViewModelPass() {
  rlDrawRenderBatchActive();
  glClear(GL_DEPTH_BUFFER_BIT);
  Camera3D vc{};
  vc.position = {0, 0, 0};
  vc.target = {0, 0, -1};
  vc.up = {0, 1, 0};
  vc.fovy = 70;
  vc.projection = CAMERA_PERSPECTIVE;
  double now = GetTime();
  gfx::ViewModelState s;
  s.held = HeldItem();
  float dur = 0.3f;
  switch (s.held) {
    case ItemSword: dur = 0.35f; break;
    case ItemKnockStick: dur = 0.45f; break;
    case ItemShovel: dur = 0.25f; break;
    case ItemBow: dur = 0.45f; break;
    case ItemPistol: dur = 0.22f; break;
    case ItemNone: dur = 0.25f; break;
    case ItemBlocks: case ItemReinforced: case ItemAnchor: dur = 0.2f; break;
    case ItemGustCannon: case ItemBubbleCannon: case ItemGravityGun: dur = 0.35f; break;
    case ItemApple: case ItemMedkit: dur = 0.5f; break;
    default: dur = GetItemInfo(s.held).cat == CatBuff ? 0.55f : 0.45f; break;
  }
  float at = float(now - actionStart_) / dur;
  s.actionT = (actionItem_ == s.held && at <= 1.0f) ? at : -1;
  // a consumed item (last grenade, apple...) keeps playing its animation from the now empty hand
  if (s.held == ItemNone && actionItem_ != ItemNone && actionItem_ >= 0 && at <= 1.0f) {
    s.held = actionItem_;
    s.actionT = at;
  }
  s.equipT = std::min(1.0f, float(now - equipTime_) / 0.2f);
  s.bobPhase = bobPhase_;
  s.bobAmount = bobAmount_;
  s.muzzleFlash = now < muzzleUntil_;
  s.slot = mySlot_;
  s.look = myLook_;
  s.grabbed = myGrab_;
  s.time = float(now);
  BeginMode3D(vc);
  gfx::DrawViewModel(s);
  EndMode3D();
}

void ClientGame::FillHud(ui::HudData& h) {
  double now = GetTime();
  h.screenW = GetScreenWidth();
  h.screenH = GetScreenHeight();
  h.mySlot = mySlot_;
  h.hp = std::max(0, hp_);
  h.maxHp = kMaxHealth;
  h.alive = phase_ != Phase::Playing || alive_;
  h.spectating = phase_ == Phase::Playing && !alive_;
  h.respawnIn = respawnIn_;
  for (int i = 0; i < kInvSlots; ++i) h.inv[i] = inv_[i];
  h.selected = held_;
  float sinceEquip = float(now - equipTime_);
  h.selectedNameT = sinceEquip < 1.5f ? 1.0f : std::max(0.0f, 1.0f - (sinceEquip - 1.5f) / 0.5f);
  h.useReady = useCdLen_ > 0 ? std::clamp(1.0f - float((useReadyAt_ - now) / useCdLen_), 0.0f, 1.0f) : 1.0f;
  for (int i = 0; i < BuffCount; ++i) h.buffLeft[i] = buffLeft_[i];
  h.buildTargetShown = alive_ && hasTarget_ && HeldItem() == ItemBlocks;
  h.buildTargetValid = placeValid_;

  h.roundState = roundState_;
  h.roundNo = roundNo_;
  h.alivePlayers = roundAlive_;
  h.roundTimeLeft = roundTimeLeft_;
  h.nextItemIn = nextItemIn_;
  h.countdownNumber = roundState_ == int(proto::RoundState::Countdown) ? int(std::ceil(roundTimeLeft_)) : 0;
  h.gasActive = gasActive_;
  h.gasLevel = gasLevel_;
  h.gasRiseIn = gasNextRise_;
  V3 viewEye = alive_ ? EyePos() : specPos_;
  h.inGas = gasActive_ && viewEye.y < gasShown_;
  for (int k = 0; k < 4; ++k) {
    h.toastItem[k] = toasts_[k].item;
    h.toastCount[k] = toasts_[k].count;
    h.toastAge[k] = toasts_[k].t < 0 ? -1.0f : float(now - toasts_[k].t);
  }
  for (int i = 0; i < kInvSlots; ++i) h.slotPop[i] = std::max(0.0f, 1.0f - float(now - slotPop_[i]) / 0.45f);
  float pt = float(now - popupAt_);
  h.popupT = pt < 2.5f ? (pt < 2.0f ? 1.0f : 1.0f - (pt - 2.0f) / 0.5f) : 0.0f;
  h.popupItem = popupItem_;
  h.gasWarn = gasWarn_;
  h.matchPhase = matchPhase_;
  h.knocked = myCtl_ == proto::CtlRagdoll && alive_;
  FillTutorialHud(h);
  h.popupCount = popupCount_;
  h.popupFull = popupFull_;

  h.players = phase_ == Phase::Playing ? int(remotes_.size()) + 1 : 0;
  h.maxPlayers = maxPlayers_;
  h.kills = kills_;
  h.deaths = deaths_;
  h.wins = wins_;
  h.connected = net_.State() == net::ConnState::Open;
  h.connStatus = net_.StateName();
  h.damageFlash = damageFlash_;
  h.healFlash = healFlash_;
  h.damageDirT = damageDirT_;
  V3 to = damageFrom_ - RenderFeet();
  h.damageDirAngle = std::atan2(Dot(to, RightFlat(yaw_)), Dot(to, ForwardFlat(yaw_)));
  h.hitMarker = hitMarker_;
  h.hitMarkerKill = hitMarkerKill_;

  // scoreboard rows sorted by wins, then kills
  h.rowCount = 0;
  if (phase_ == Phase::Playing) {
    h.rows[h.rowCount++] = {myId_, mySlot_, kills_, deaths_, wins_, hp_, alive_, true, NameOf(myId_), false};
    for (const auto& kv : remotes_)
      if (h.rowCount < 10) {
        const RemotePlayer& r = kv.second;
        auto mt = meta_.find(r.id);
        bool bot = mt != meta_.end() && mt->second.bot;
        h.rows[h.rowCount++] = {r.id, r.slot, r.kills, r.deaths, r.wins, r.hp, r.alive, false, NameOf(r.id), bot};
      }
    h.roomCode = room_.c_str();
    h.roomPrivate = roomPriv_;
    std::sort(h.rows, h.rows + h.rowCount, [](const ui::ScoreRow& a, const ui::ScoreRow& b) {
      if (a.wins != b.wins) return a.wins > b.wins;
      return a.kills != b.kills ? a.kills > b.kills : a.deaths < b.deaths;
    });
  }
  h.showScoreboard = phase_ == Phase::Playing && (IsKeyDown(KEY_TAB) || roundState_ == int(proto::RoundState::Over));
  h.feedCount = feedCount_;
  for (int i = 0; i < feedCount_; ++i) h.feed[i] = feed_[i];

  if (phase_ == Phase::Playing) {
    if (now < bannerUntil_) {
      h.centerTitle = bannerTitle_;
      h.centerSub = bannerSub_;
      h.centerColor = bannerColor_;
    } else if (!alive_ && subText_[0] && (now < deathShownUntil_ || respawnIn_ > 0)) {
      h.centerTitle = "YOU DIED";
      h.centerColor = Color{230, 60, 50, 255};
      if (respawnIn_ > 0) std::snprintf(deathText_, sizeof(deathText_), "%s  -  respawning in %.1f s", subText_, respawnIn_);
      else std::snprintf(deathText_, sizeof(deathText_), "%s  -  spectating until the next round", subText_);
      h.centerSub = deathText_;
    }
    if (roundState_ == int(proto::RoundState::Warmup) && remotes_.empty())
      h.topNote = roomPriv_ ? "Warm-up: invite friends - the round starts when a second player joins"
                            : "Warm-up: the round starts when a second player joins";
    else if (roundState_ == int(proto::RoundState::Countdown))
      h.topNote = "Get ready - you are frozen on your pillar";
  }

  h.voteLeft = voteLeft_;
  h.voteYes = voteYes_;
  h.voteNo = voteNo_;
  h.voteNeed = voteNeed_;
  h.myVote = myVote_;
  h.voteCaller = voteCaller_ >= 0 ? NameOf(voteCaller_) : "";
  h.voteHint = phase_ == Phase::Playing && voteLeft_ <= 0 && roundState_ == int(proto::RoundState::Live);
  float ct = float(controlsUntil_ - now);
  h.controlsT = phase_ == Phase::Playing && ct > 0 && !training_ ? std::min(1.0f, ct / 0.6f) : 0.0f;

  h.showDebug = showDebug_;
  ui::DebugInfo& d = h.dbg;
  d.fps = fps_;
  d.tickRate = tickRate_;
  d.snapRate = snapRate_;
  d.playerId = myId_;
  d.slot = mySlot_;
  d.players = h.players;
  d.pingMs = pingMs_;
  d.conn = net_.StateName();
  V3 fp = RenderFeet();
  d.pos[0] = fp.x; d.pos[1] = fp.y; d.pos[2] = fp.z;
  d.vel[0] = pred_.vel.x; d.vel[1] = pred_.vel.y; d.vel[2] = pred_.vel.z;
  d.onGround = pred_.onGround;
  d.pendingInputs = int(pending_.size());
  d.chunksDrawn = mesh_.ChunksDrawn();
  d.remotePlayers = int(remotes_.size());
  d.projectiles = int(projViews_.size());
  d.reconcileError = lastCorrection_;
  d.kbIn = kbIn_;
  d.kbOut = kbOut_;
  d.serverTick = serverTick_;
}

}  // namespace bf

namespace bf {

// World objects of the physics items. Colors follow the item colors so the effect says which item made it.
// Trail / aura particles of one character (shop trails, plus the sparkles of the Galaxy and Storm skins).
// Emitted on a shared 14 Hz clock, only near the camera, so ten players add well under 100 live particles.
void ClientGame::EmitCosmeticParticles(const Look& lk, V3 feet, float moving, bool idleToo) {
  const int trail = lk.Cos(CosTrail), skin = lk.Cos(CosSkin);
  if (!trail && skin != 14 && skin != 15) return;
  const double now = GetTime();
  auto rnd = []() { return float(GetRandomValue(0, 1000)) / 1000.0f; };
  if (rnd() > GetFrameTime() * 14.0f) return;   // about 14 emissions a second per character
  Vector3 f{feet.x, feet.y, feet.z};
  const bool go = moving > 0.2f;
  switch (trail) {
    case 1: if (go) fx_.Burst({f.x + rnd() * 0.4f - 0.2f, f.y + 0.15f + rnd() * 0.5f, f.z + rnd() * 0.4f - 0.2f},
                              Color{255, 220, 90, 255}, 2, 0.6f, 0.06f, 0.6f, false); break;
    case 2: if (go) fx_.Burst({f.x, f.y + 0.5f + rnd() * 0.6f, f.z}, Color{170, 225, 255, 200}, 1, 0.8f, 0.12f, 0.9f, false); break;
    case 3: if (go) { fx_.Burst({f.x, f.y + 0.08f, f.z}, Color{255, 140, 30, 255}, 2, 0.7f, 0.11f, 0.35f, false);
                      fx_.Burst({f.x, f.y + 0.12f, f.z}, Color{255, 230, 90, 255}, 1, 0.5f, 0.07f, 0.3f, false); } break;
    case 4: if (go) fx_.Burst({f.x, f.y + 0.9f, f.z}, gfx::Hue(float(now) * 0.5f), 2, 0.25f, 0.13f, 0.8f, false); break;
    case 5: {  // lightning aura: sparks around the whole body, even standing still
      float a = rnd() * 6.283f;
      fx_.Burst({f.x + std::cos(a) * 0.45f, f.y + rnd() * 1.8f, f.z + std::sin(a) * 0.45f}, Color{200, 235, 255, 255}, 2, 2.5f,
                0.05f, 0.15f, false);
      break;
    }
    default: break;
  }
  if (skin == 14 && (go || idleToo || rnd() < 0.5f))
    fx_.Burst({f.x + rnd() * 0.6f - 0.3f, f.y + 0.4f + rnd() * 1.2f, f.z + rnd() * 0.6f - 0.3f},
              rnd() < 0.5f ? Color{255, 255, 255, 255} : Color{190, 150, 255, 255}, 1, 0.3f, 0.05f, 0.7f, false);
  if (skin == 15 && rnd() < 0.6f)
    fx_.Burst({f.x + rnd() * 0.5f - 0.25f, f.y + 0.3f + rnd() * 1.3f, f.z + rnd() * 0.5f - 0.25f}, Color{170, 220, 255, 255}, 1,
              2.0f, 0.04f, 0.15f, false);
}

// Cracks on the block being broken: dark lines spreading over every face as the hold progresses, plus a
// slight darkening. Deterministic per cell, so the pattern grows instead of flickering.
void ClientGame::DrawDigCracks() const {
  if (!digActive_ || digProg_ <= 0.02f) return;
  const float p = std::min(1.0f, digProg_);
  const Vector3 c{digCell_.x + 0.5f, digCell_.y + 0.5f, digCell_.z + 0.5f};
  DrawCube(c, 1.006f, 1.006f, 1.006f, Color{0, 0, 0, (unsigned char)(70 * p)});
  const Color ink{25, 18, 12, 230};
  const int lines = 2 + int(p * 9.0f);
  unsigned seed = unsigned(digCell_.x * 73856093) ^ unsigned(digCell_.y * 19349663) ^ unsigned(digCell_.z * 83492791);
  auto rnd = [&seed]() { seed = seed * 1664525u + 1013904223u; return float((seed >> 8) & 0xFFFF) / 65535.0f; };
  const float e = 0.507f;
  for (int face = 0; face < 6; ++face) {
    const int ax = face / 2;                      // 0 x, 1 y, 2 z
    const float side = (face % 2) ? e : -e;
    auto pt = [&](float u, float v) {             // u, v in -0.5..0.5 on the face
      Vector3 q = c;
      if (ax == 0) { q.x += side; q.y += u; q.z += v; }
      else if (ax == 1) { q.y += side; q.x += u; q.z += v; }
      else { q.z += side; q.x += u; q.y += v; }
      return q;
    };
    float u = (rnd() - 0.5f) * 0.3f, v = (rnd() - 0.5f) * 0.3f;   // cracks start near the middle and branch out
    for (int i = 0; i < lines; ++i) {
      float nu = std::clamp(u + (rnd() - 0.5f) * 0.45f, -0.48f, 0.48f);
      float nv = std::clamp(v + (rnd() - 0.5f) * 0.45f, -0.48f, 0.48f);
      DrawLine3D(pt(u, v), pt(nu, nv), ink);
      if (i % 3 == 2) { u = (rnd() - 0.5f) * 0.3f; v = (rnd() - 0.5f) * 0.3f; } else { u = nu; v = nv; }
    }
  }
}

// Dropped item icons floating over the drops (count under it), hidden behind blocks and far away.
void ClientGame::DrawDropIcons(const Camera3D& cam) {
  V3 eye{cam.position.x, cam.position.y, cam.position.z};
  V3 fwd = Norm(V3{cam.target.x, cam.target.y, cam.target.z} - eye);
  for (const auto& e : ents_) {
    if (e.kind != proto::EntDrop) continue;
    auto it = dropDisp_.find(e.id);
    V3 p = it != dropDisp_.end() ? it->second : e.pos;
    V3 top = p + V3{0, 0.75f + 0.08f * std::sin(float(GetTime()) * 3.0f + float(e.id)), 0};
    V3 to = top - eye;
    float dist = Len(to);
    if (dist > 28.0f || Dot(to, fwd) <= 0.1f) continue;
    if (world_.Raycast(eye, Norm(to), dist).hit) continue;
    Vector2 s = GetWorldToScreen(RV(top), cam);
    float size = std::clamp(60.0f / dist, 14.0f, 46.0f) * std::clamp(GetScreenHeight() / 720.0f, 0.8f, 1.6f);
    DrawCircleV(s, size * 0.62f, Fade(Color{20, 24, 44, 255}, 0.55f));
    ui::DrawItemIcon(e.a, s.x, s.y, size);
    int n = int(e.r + 0.5f);
    if (n > 1) ui::FText(TextFormat("x%d", n), s.x + size * 0.35f, s.y + size * 0.2f, size * 0.42f, WHITE);
  }
}

void ClientGame::DrawPhysicsObjects(float now) {
  // dropped items: a small glowing crate in the item's colour, bobbing and spinning, with a soft shadow
  {
    const double t = GetTime();
    const float dt = float(std::min(0.1, t - dropDrawT_));
    dropDrawT_ = t;
    for (auto it = dropDisp_.begin(); it != dropDisp_.end();) {   // forget drops that are gone
      bool live = false;
      for (const auto& e : ents_) if (e.kind == proto::EntDrop && e.id == it->first) { live = true; break; }
      it = live ? std::next(it) : dropDisp_.erase(it);
    }
    for (const auto& e : ents_) {
      if (e.kind != proto::EntDrop) continue;
      auto ins = dropDisp_.emplace(e.id, e.pos);
      V3& d = ins.first->second;
      d += (e.pos - d) * std::min(1.0f, dt * 14.0f);
      const ItemInfo& info = GetItemInfo(e.a);
      Color col{info.r, info.g, info.b, 255};
      float bob = 0.08f * std::sin(now * 3.0f + float(e.id));
      bool fading = e.t < 5.0f && std::fmod(now, 0.4f) < 0.2f;   // blinks before it disappears
      DrawCylinder({d.x, d.y - 0.19f, d.z}, 0.32f, 0.32f, 0.01f, 10, Color{0, 0, 0, 70});
      rlPushMatrix();
      rlTranslatef(d.x, d.y + 0.12f + bob, d.z);
      rlRotatef(now * 90.0f + float(e.id) * 40.0f, 0, 1, 0);
      if (!fading) {
        DrawCube({0, 0, 0}, 0.34f, 0.34f, 0.34f, col);
        DrawCubeWires({0, 0, 0}, 0.35f, 0.35f, 0.35f, Color{255, 255, 255, 200});
        DrawCube({0, 0, 0}, 0.46f, 0.46f, 0.46f, Color{255, 245, 200, 45});   // soft glow shell
      }
      rlPopMatrix();
    }
  }

  // falling structures: the moving cells, interpolated between snapshots
  for (const auto& f : falling_) {
    float k = f.tCur > f.tPrev ? float((GetTime() - f.tCur) / std::max(0.01, f.tCur - f.tPrev)) : 0.0f;
    float off = f.off + (f.off - f.offPrev) * std::clamp(k, 0.0f, 1.0f);
    for (const auto& c : f.cells) {
      Color col = c.value == CellReinforced ? Color{150, 150, 160, 255}
                  : c.value == CellAnchor   ? Color{120, 135, 145, 255}
                                            : Color{196, 140, 82, 255};
      Vector3 p{c.cell.x + 0.5f, c.cell.y + 0.5f + off, c.cell.z + 0.5f};
      DrawCube(p, 1.0f, 1.0f, 1.0f, col);
      DrawCubeWires(p, 1.005f, 1.005f, 1.005f, Color{80, 56, 36, 255});
      if (c.value == CellAnchor) DrawCube({p.x, p.y, p.z}, 0.3f, 0.6f, 1.01f, Color{60, 225, 245, 255});
    }
  }
  // slime patches: flat glossy green blobs a little above the surface
  for (const auto& e : ents_) {
    if (e.kind != proto::EntSlime) continue;
    float fade = std::min(1.0f, e.t / 2.0f);
    float y = e.pos.y + 0.03f;
    for (int i = 0; i < 7; ++i) {
      float a = float(i) * 2.399f + float(e.id);
      float r = i == 0 ? 0.0f : e.r * 0.55f;
      float s = i == 0 ? e.r * 1.3f : e.r * 0.7f;
      float wob = 1.0f + 0.05f * std::sin(now * 3.0f + float(i));
      DrawCube({e.pos.x + std::cos(a) * r, y + 0.01f * float(i % 3), e.pos.z + std::sin(a) * r}, s * wob, 0.05f, s * wob,
               Color{110, 225, 40, (unsigned char)(190 * fade)});
    }
    DrawCube({e.pos.x - 0.3f, y + 0.05f, e.pos.z - 0.2f}, 0.5f, 0.03f, 0.3f, Color{210, 255, 160, (unsigned char)(150 * fade)});
  }
  // gravity fields: dark core, swirling purple rings, shards spiralling in
  for (const auto& e : ents_) {
    if (e.kind != proto::EntField) continue;
    float grow = std::min(1.0f, (kOrbTime - e.t) * 3.0f) * std::min(1.0f, e.t * 2.0f);
    Vector3 c{e.pos.x, e.pos.y, e.pos.z};
    DrawSphereEx(c, 0.5f * grow, 8, 8, Color{40, 10, 70, 255});
    DrawSphereEx(c, 0.75f * grow, 8, 8, Color{160, 70, 240, 90});
    rlPushMatrix();
    rlTranslatef(c.x, c.y, c.z);
    for (int ring = 0; ring < 3; ++ring) {
      rlPushMatrix();
      rlRotatef(now * (90.0f + 40.0f * ring), 0.3f * ring, 1.0f, 0.2f);
      float rr = (1.5f + ring * 1.6f) * grow;
      DrawCubeWires({0, 0, 0}, rr * 2, 0.05f, rr * 2, Color{190, 110, 255, (unsigned char)(200 - ring * 50)});
      rlPopMatrix();
    }
    for (int i = 0; i < 14; ++i) {  // shards falling inward on a spiral
      float ph = std::fmod(now * 0.8f + float(i) * 0.071f, 1.0f);
      float r = e.r * (1.0f - ph) * grow;
      float a = float(i) * 2.399f + ph * 6.0f;
      DrawCube({std::cos(a) * r, std::sin(float(i)) * 1.2f * (1.0f - ph), std::sin(a) * r}, 0.16f, 0.16f, 0.16f, Color{60, 30, 90, 255});
    }
    rlPopMatrix();
    DrawSphereWires(c, e.r * grow, 6, 10, Color{170, 90, 255, 40});  // the edge of the pull
  }
  // bubbles: iridescent glassy sphere with a highlight; a rider sits inside (drawn by the player pass)
  for (const auto& e : ents_) {
    if (e.kind != proto::EntBubble) continue;
    float wob = 1.0f + 0.04f * std::sin(now * 5.0f + float(e.id));
    float r = e.r * wob;
    Vector3 c{e.pos.x, e.pos.y, e.pos.z};
    bool ending = e.t < 1.5f && std::fmod(now, 0.25f) < 0.12f;  // flickers just before it pops
    unsigned char a = ending ? 40 : 70;
    DrawSphereEx(c, r, 12, 12, Color{200, 170, 255, a});
    DrawSphereEx(c, r * 0.97f, 12, 12, Color{150, 230, 255, (unsigned char)(a / 2)});
    DrawSphereWires(c, r, 8, 12, Color{235, 220, 255, 70});
    DrawSphereEx({c.x - r * 0.35f, c.y + r * 0.45f, c.z - r * 0.2f}, r * 0.16f, 6, 6, Color{255, 255, 255, 200});
  }
}

}  // namespace bf

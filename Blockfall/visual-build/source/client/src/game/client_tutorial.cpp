// First-time training: a short course that teaches the real controls with the real game. The server runs an
// ordinary room in "training" mode (no rounds, a target dummy, items on request, server/src/game/training.cpp);
// this file decides which objective is active, what the one next action is, and where the marker in the world is.
// The player never has to read: the HUD shows the exact key or button moving, the hotbar slot glows, a beacon
// marks the place, an arrow points to it when it is off screen, and everything gets louder after a few idle seconds.
// Completion is reported to the page (bfGameEvent "tutorial_done"), which saves it and opens character creation.
#include <algorithm>
#include <cmath>
#include "game/client_game.h"
#include "rlgl.h"
#include "ui/icons.h"

namespace bf {

namespace {
enum Obj : int { ObjClick = 0, ObjLook, ObjWalk, ObjJump, ObjDig, ObjDrop, ObjHeal, ObjBuild, ObjPush, ObjFall, ObjDone };
// picture per objective in the progress strip (ObjLook .. ObjFall)
constexpr int kObjIcons[] = {ui::GlyphCode(ui::GlyphEye),  ui::GlyphCode(ui::GlyphMove), ui::GlyphCode(ui::GlyphJump),
                             ItemShovel,                   ui::GlyphCode(ui::GlyphFall), ItemApple,
                             ItemBlocks,                   ItemGustCannon,               ItemAirbag};
constexpr int kObjCount = int(sizeof(kObjIcons) / sizeof(kObjIcons[0]));
// what the server has to prepare for an objective (0 = nothing)
int ServerStep(int obj) {
  switch (obj) {
    case ObjDig: return kTrainDig;
    case ObjDrop: return kTrainDrop;
    case ObjHeal: return kTrainHeal;
    case ObjBuild: return kTrainBuild;
    case ObjPush: return kTrainPush;
    case ObjFall: return kTrainFall;
    default: return 0;
  }
}
constexpr int kJumpsNeeded = 2, kOrbs = 2, kPads = 2;

// Course positions (world). The server builds the same course around pillar 0.
V3 Course(float dx, float y, float dz) {
  int cx, cz;
  World::PillarCell(0, cx, cz);
  return {float(cx) + dx, y, float(cz) + dz};
}
V3 OrbPos(int i) { return Course(3.0f, kPillarTop + 2.2f, i == 0 ? -4.5f : 5.5f); }   // left, then right of the spawn view
V3 PadPos(int i) { return i == 0 ? Course(-1.9f, kPillarTop, -2.0f) : Course(0.5f, kPillarTop, 1.6f); }
V3 DropPos() { return Course(-5.5f, kPillarTop - 6.0f, 0.5f); }
V3 TowerPos() { return Course(-3.5f, kPillarTop - 6.0f, 0.5f); }   // right beside the main deck: build up, step over
V3 HoopPos() { return Course(0.5f, kPillarTop + 0.2f, -4.6f); }
CellPos DirtCell(int i) {
  int cx, cz;
  World::PillarCell(0, cx, cz);
  return {cx + kTrainDirtX + i, kPillarTop, cz + kTrainDirtZ};
}
float FlatDist(const V3& a, const V3& b) { return std::hypot(a.x - b.x, a.z - b.z); }
Vector3 RV(const V3& v) { return {v.x, v.y, v.z}; }
V3 UpOf(float yaw, float pitch) { return DirFromYawPitch(yaw, pitch + kPi * 0.5f); }
}  // namespace

int ClientGame::TutDirtLeft(CellPos* first) const {
  int n = 0;
  for (int i = kTrainDirtCount - 1; i >= 0; --i) {
    const CellPos c = DirtCell(i);
    if (world_.Get(c.x, c.y, c.z) != CellDirt) continue;
    if (first) *first = c;
    ++n;
  }
  return n;
}

int ClientGame::TutSlotOf(int item) const {
  for (int i = 0; i < kInvSlots; ++i)
    if (inv_[i].item == item && inv_[i].count > 0) return i;
  return -1;
}

void ClientGame::TutorialSend() {
  const int s = ServerStep(tutStep_);
  if (s > 0) net_.Send("{\"t\":\"tut\",\"s\":" + std::to_string(s) + "}");
  tutSentAt_ = GetTime();
}

void ClientGame::TutorialAdvance() {
  ++tutStep_;
  tutStepAt_ = tutBusyAt_ = GetTime();
  tutPart_ = 0;
  tutJumps_ = 0;
  tutDoneFlash_ = tutStep_ > ObjLook ? 1.0f : 0.0f;
  Sfx(tutStep_ >= ObjDone ? SfxMilestone : SfxItem);
  TutorialSend();
  platform::GameEvent("tutorial_step", tutStep_);
  if (tutStep_ == ObjDone) ShowBanner("GREAT!", ui::GlyphCode(ui::GlyphTrophy), Color{255, 214, 74, 255}, 3.0f);
}

// Back on the course after a fall: the same objective goes on (the server puts the player where it starts).
void ClientGame::TutorialOnSpawn() {
  if (!training_) return;
  tutStepAt_ = tutBusyAt_ = GetTime();
  if (tutStep_ == ObjHeal) tutPart_ = 0;
  TutorialSend();
}

void ClientGame::UpdateTutorial(float dt) {
  if (!training_ || phase_ != Phase::Playing) return;
  tutDoneFlash_ = std::max(0.0f, tutDoneFlash_ - dt * 1.5f);
  const double now = GetTime();
  TutorialGuide();
  if (tutStep_ == ObjClick) {
    if (platform::PointerLocked() || tutLook_ > 0.5f) TutorialAdvance();
    return;
  }
  if (now - tutStepAt_ < 0.7) return;  // a short beat between objectives
  const float top = float(kPillarTop);
  const V3 feet = pred_.pos;
  auto part = [&](const V3& at, Color c) {  // one orb / pad done
    ++tutPart_;
    tutBusyAt_ = now;
    fx_.Burst(RV(at), c, 22, 4.0f, 0.12f, 0.6f, false);
    Sfx(SfxItem);
  };
  // lost the item this objective needs (shot all the ammo, placed all the blocks): ask for more
  auto refill = [&](int item) {
    if (alive_ && TutSlotOf(item) < 0 && now - tutStepAt_ > 1.5 && now - tutSentAt_ > 1.5) TutorialSend();
  };
  switch (tutStep_) {
    case ObjLook: {
      const V3 to = Norm(OrbPos(tutPart_) - EyePos());
      if (Dot(to, DirFromYawPitch(yaw_, pitch_)) > std::cos(0.17f)) part(OrbPos(tutPart_), Color{90, 220, 255, 255});
      if (tutPart_ >= kOrbs) TutorialAdvance();
      break;
    }
    case ObjWalk:
      if (FlatDist(feet, PadPos(tutPart_)) < 0.85f) part(PadPos(tutPart_) + V3{0, 0.4f, 0}, Color{255, 214, 74, 255});
      if (tutPart_ >= kPads) TutorialAdvance();
      break;
    case ObjJump:
      if (tutJumps_ != tutPart_) { tutPart_ = tutJumps_; tutBusyAt_ = now; }
      if (tutJumps_ >= kJumpsNeeded && pred_.onGround) TutorialAdvance();
      break;
    case ObjDig: {
      const int dug = kTrainDirtCount - TutDirtLeft(nullptr);
      if (dug != tutPart_) { tutPart_ = dug; tutBusyAt_ = now; }
      if (digActive_) tutBusyAt_ = now;
      if (dug >= kTrainDirtCount) TutorialAdvance();
      break;
    }
    case ObjDrop:
      if (alive_ && pred_.onGround && feet.y < top - 3.0f && feet.y > top - 9.0f) TutorialAdvance();
      break;
    case ObjHeal:
      if (TutSlotOf(ItemApple) >= 0) tutPart_ = 1;   // got it ...
      else if (tutPart_ == 1) TutorialAdvance();     // ... and ate it
      else refill(ItemApple);
      break;
    case ObjBuild: {
      const int up = std::max(0, int(std::lround(feet.y - (top - 6.0f))));
      if (pred_.onGround && up > tutPart_) { tutPart_ = up; tutBusyAt_ = now; }
      if (alive_ && pred_.onGround && feet.y >= top - 0.1f) TutorialAdvance();
      else refill(ItemBlocks);
      break;
    }
    case ObjPush: {
      bool down = tutDummyHit_;
      for (const auto& kv : remotes_)
        if (!kv.second.alive || kv.second.pos.y < top - 3.0f) down = true;
      if (down) TutorialAdvance();
      else refill(ItemGustCannon);
      break;
    }
    case ObjFall:
      if (tutAirbag_ || (alive_ && pred_.onGround && feet.y < 12.0f)) TutorialAdvance();
      break;
    case ObjDone:
      if (!tutReported_ && now - tutStepAt_ > 3.0) {
        tutReported_ = true;
        platform::GameEvent("tutorial_done", 1);  // the page saves it, leaves the room, opens character creation
      }
      break;
    default:
      break;
  }
}

// The one thing to do right now: which picture, which slot, where the marker is.
void ClientGame::TutorialGuide() {
  TutGuide g;
  const float top = float(kPillarTop);
  const V3 feet = pred_.pos, eye = EyePos(), dir = DirFromYawPitch(yaw_, pitch_);
  auto mark = [&](const V3& p, int kind) { g.mark = true; g.markPos = p; g.markKind = kind; };
  auto aimAt = [&](const V3& p) {  // which way the mouse has to go
    const V3 to = Norm(p - eye);
    float x = Dot(to, RightFlat(yaw_)), y = -Dot(to, UpOf(yaw_, pitch_));
    if (Dot(to, dir) < 0) { x = x < 0 ? -1.0f : 1.0f; y = 0; }
    const float l = std::max(0.001f, std::hypot(x, y));
    g.aimX = x / l;
    g.aimY = y / l;
    g.prompt = ui::TutLookAt;
    g.word = "LOOK";
  };
  auto offAim = [&](const V3& p, float rad) { return Dot(Norm(p - eye), dir) < std::cos(rad); };
  auto walkTo = [&](const V3& p) {  // the keys that lead there from the current view
    V3 to = p - feet;
    to.y = 0;
    to = Norm(to);
    const float f = Dot(to, ForwardFlat(yaw_)), r = Dot(to, RightFlat(yaw_));
    g.keys = (f > 0.38f ? 1u : 0u) | (r < -0.38f ? 2u : 0u) | (f < -0.38f ? 4u : 0u) | (r > 0.38f ? 8u : 0u);
    g.prompt = ui::TutWalkTo;
    g.word = "WALK";
  };
  auto select = [&](int item) {  // false = it is already in the hand
    if (HeldItem() == item) return false;
    const int s = TutSlotOf(item);
    if (s < 0) return true;  // on its way from the server
    g.slot = s;
    g.item = item;
    g.prompt = ui::TutSelect;
    g.word = nullptr;
    return true;
  };
  switch (tutStep_) {
    case ObjClick:
      g.prompt = ui::TutClick;
      g.word = "CLICK";
      break;
    case ObjLook:
      if (tutPart_ < kOrbs) { mark(OrbPos(tutPart_), MarkOrb); aimAt(OrbPos(tutPart_)); }
      g.count = tutPart_; g.need = kOrbs;
      break;
    case ObjWalk:
      if (tutPart_ < kPads) { mark(PadPos(tutPart_), MarkPad); walkTo(PadPos(tutPart_)); }
      g.count = tutPart_; g.need = kPads;
      break;
    case ObjJump:
      g.prompt = ui::TutJump;
      g.word = "JUMP";
      g.count = tutPart_; g.need = kJumpsNeeded;
      break;
    case ObjDig: {
      CellPos c;
      g.count = tutPart_; g.need = kTrainDirtCount;
      if (TutDirtLeft(&c) == 0) break;
      const V3 mid{c.x + 0.5f, c.y + 0.5f, c.z + 0.5f};
      mark(mid, MarkCell);
      if (select(ItemShovel)) break;
      const bool onDirt = hasTarget_ && world_.Get(hitCell_.x, hitCell_.y, hitCell_.z) == CellDirt;
      if (onDirt) { g.prompt = ui::TutHoldClick; g.item = ItemShovel; g.word = "HOLD"; }
      else if (FlatDist(feet, mid) > 4.0f) walkTo(mid);
      else aimAt(mid);
      break;
    }
    case ObjDrop: {
      mark(DropPos(), MarkPad);
      walkTo(DropPos());
      g.word = "DROP DOWN";
      break;
    }
    case ObjHeal:
      if (select(ItemApple)) break;
      if (HeldItem() == ItemApple) { g.prompt = ui::TutClick; g.item = ItemApple; g.word = "EAT"; }
      break;
    case ObjBuild:
      g.progress = std::clamp((feet.y - (top - 6.0f)) / 6.0f, 0.0f, 1.0f);
      if (pred_.onGround && feet.y < top - 5.5f && FlatDist(feet, TowerPos()) > 0.55f) {  // the right place first
        mark(TowerPos(), MarkPad);
        walkTo(TowerPos());
        break;
      }
      if (select(ItemBlocks)) break;
      if (pitch_ > -1.05f) {
        g.prompt = ui::TutLookAt;
        g.aimX = 0;
        g.aimY = 1;
        g.word = "LOOK DOWN";
      } else {
        g.prompt = ui::TutTower;
        g.word = "HOLD BOTH";
      }
      break;
    case ObjPush: {
      const RemotePlayer* d = nullptr;
      for (const auto& kv : remotes_) d = &kv.second;
      if (!d) break;
      const V3 chest = d->pos + V3{0, 1.1f, 0};
      mark(d->pos + V3{0, 2.1f, 0}, MarkTarget);
      if (select(ItemGustCannon)) break;
      if (Len(chest - eye) > 6.0f) walkTo(d->pos);
      else if (offAim(chest, 0.22f)) aimAt(chest);
      else { g.prompt = ui::TutClick; g.item = ItemGustCannon; g.word = "PUSH"; }
      break;
    }
    case ObjFall:
      if (TutSlotOf(ItemAirbag) < 0) break;  // on its way
      mark(HoopPos(), MarkHoop);
      walkTo(HoopPos());
      g.item = ItemAirbag;
      g.word = "JUMP OFF";
      if (!pred_.onGround && feet.y < top - 1.5f) { g.prompt = ui::TutNone; g.mark = false; }
      break;
    default: break;
  }
  if (g.prompt != tutGuide_.prompt || g.slot != tutGuide_.slot) tutBusyAt_ = GetTime();  // a new action: start calm
  tutGuide_ = g;
}

float ClientGame::TutUrge() const { return std::clamp((float(GetTime() - tutBusyAt_) - 6.0f) / 2.0f, 0.0f, 1.0f); }

// The marker itself, inside BeginMode3D.
void ClientGame::DrawTutorialMarkers() const {
  if (!training_ || phase_ != Phase::Playing || !tutGuide_.mark || tutDoneFlash_ > 0.15f) return;
  const float t = float(GetTime()), bob = std::fabs(std::sin(t * 3.2f)), urge = TutUrge();
  const Vector3 p = RV(tutGuide_.markPos);
  const Color gold{255, 206, 50, 255};
  auto arrow = [&](float y, float k) {  // fat arrow pointing down
    y += 0.25f + bob * 0.45f;
    DrawCylinderEx({p.x, y, p.z}, {p.x, y + 0.55f * k, p.z}, 0.0f, 0.42f * k, 14, gold);
    DrawCylinderEx({p.x, y + 0.55f * k, p.z}, {p.x, y + 1.15f * k, p.z}, 0.17f * k, 0.17f * k, 12, gold);
  };
  auto ring = [&](Vector3 c, float r, float th, Vector3 axis, float ang, Color col) {
    rlPushMatrix();
    rlTranslatef(c.x, c.y, c.z);
    rlRotatef(ang, axis.x, axis.y, axis.z);
    const int n = 28;
    for (int i = 0; i < n; ++i) {
      const float a = 2 * kPi * float(i) / float(n), b = 2 * kPi * float(i + 1) / float(n);
      DrawCylinderEx({std::cos(a) * r, 0, std::sin(a) * r}, {std::cos(b) * r, 0, std::sin(b) * r}, th, th, 6, col);
    }
    rlPopMatrix();
  };
  auto beam = [&](float r, float h) {  // soft light column
    rlDrawRenderBatchActive();
    rlDisableDepthMask();
    for (int i = 3; i >= 1; --i) DrawCylinderEx(p, {p.x, p.y + h, p.z}, r * float(i) / 3.0f, r * float(i) / 3.0f, 18, Fade(gold, 0.10f + 0.06f * urge));
    rlDrawRenderBatchActive();
    rlEnableDepthMask();
  };
  switch (tutGuide_.markKind) {
    case MarkOrb: {
      const float r = 0.42f + 0.07f * std::sin(t * 6.0f);
      DrawSphereEx(p, r, 12, 16, Color{90, 220, 255, 255});
      DrawSphereEx({p.x - r * 0.25f, p.y + r * 0.35f, p.z}, r * 0.45f, 8, 10, WHITE);
      ring(p, r + 0.28f + 0.1f * bob, 0.045f, {1, 0, 0}, t * 90.0f, gold);
      ring(p, r + 0.28f + 0.1f * bob, 0.045f, {0, 0, 1}, t * 70.0f, gold);
      break;
    }
    case MarkPad:
      DrawCylinderEx({p.x, p.y + 0.01f, p.z}, {p.x, p.y + 0.06f, p.z}, 0.62f, 0.62f, 24, Color{255, 226, 120, 255});
      ring({p.x, p.y + 0.06f, p.z}, 0.75f + 0.35f * std::fmod(t, 1.0f), 0.05f, {0, 1, 0}, 0, gold);
      beam(0.62f, 5.0f);
      arrow(p.y + 0.9f, (1.0f + 0.35f * urge) * std::clamp(Len(tutGuide_.markPos - EyePos()) / 6.0f, 0.4f, 1.3f));
      break;
    case MarkCell: {
      const float k = 1.04f + 0.05f * bob;
      for (int i = 0; i < 3; ++i) DrawCubeWires(p, k + 0.012f * float(i), k + 0.012f * float(i), k + 0.012f * float(i), gold);
      arrow(p.y + 0.6f, 0.75f + 0.3f * urge);
      break;
    }
    case MarkTarget:
      arrow(p.y + 0.25f, 0.9f + 0.35f * urge);
      break;
    case MarkHoop:
      ring(p, 0.95f, 0.10f, {0, 1, 0}, 0, gold);
      ring({p.x, p.y - 1.4f - bob * 0.3f, p.z}, 0.75f, 0.07f, {0, 1, 0}, 0, Color{255, 170, 40, 255});
      ring({p.x, p.y - 2.8f - bob * 0.5f, p.z}, 0.55f, 0.06f, {0, 1, 0}, 0, Color{255, 130, 30, 255});
      arrow(p.y + 0.5f, 1.2f + 0.4f * urge);
      break;
    default: break;
  }
}

void ClientGame::FillTutorialHud(ui::HudData& h) const {
  if (!training_) return;
  const TutGuide& g = tutGuide_;
  h.tut = true;
  h.tutIcons = kObjIcons;
  h.tutSteps = kObjCount;
  h.tutStep = std::clamp(tutStep_ - ObjLook, 0, kObjCount);
  h.tutDone = tutDoneFlash_;
  h.tutPrompt = alive_ && GetTime() - tutStepAt_ > 0.6 ? g.prompt : int(ui::TutNone);
  h.tutKeys = g.keys;
  h.tutAimX = g.aimX;
  h.tutAimY = g.aimY;
  h.tutWord = g.word;
  h.tutSlot = h.tutPrompt == ui::TutNone ? -1 : g.slot;
  h.tutItem = g.item;
  h.tutCount = g.count;
  h.tutNeed = g.need;
  h.tutProgress = g.progress;
  h.tutUrge = TutUrge();
  h.tutMark = g.mark;
  if (g.mark) {  // on screen? otherwise the arrow on the rim points the shortest way
    const V3 to = Norm(g.markPos - EyePos());
    const float f = Dot(to, DirFromYawPitch(yaw_, pitch_)), x = Dot(to, RightFlat(yaw_)), y = Dot(to, UpOf(yaw_, pitch_));
    const float k = std::tan(75.0f * 0.5f * kPi / 180.0f), asp = float(h.screenW) / float(std::max(1, h.screenH));
    h.tutMarkOn = f > 0.05f && std::fabs(x / f) < k * asp * 0.94f && std::fabs(y / f) < k * 0.94f;
    h.tutMarkAngle = f > 0 ? std::atan2(-y, x) : std::atan2(-y * 0.25f, x);
  }
}

}  // namespace bf

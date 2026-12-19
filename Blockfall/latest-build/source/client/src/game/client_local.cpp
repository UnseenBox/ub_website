// Local player: input, fixed-step prediction, reconciliation, actions, building target; remote interpolation.
#include <algorithm>
#include <cmath>
#include "client_game.h"
#include "platform/browser.h"

namespace bf {

namespace {
constexpr float kMouseSens = 0.0023f;     // radians per pixel
constexpr double kInterpDelay = 0.1;      // remote players are drawn 100 ms in the past
// WASD, ZQSD (AZERTY keyboards report Z and Q there) and the arrow keys.
int KeyFwd() { return (IsKeyDown(KEY_W) || IsKeyDown(KEY_Z) || IsKeyDown(KEY_UP)) ? 1 : 0; }
int KeyBack() { return (IsKeyDown(KEY_S) || IsKeyDown(KEY_DOWN)) ? 1 : 0; }
int KeyLeft() { return (IsKeyDown(KEY_A) || IsKeyDown(KEY_Q) || IsKeyDown(KEY_LEFT)) ? 1 : 0; }
int KeyRight() { return (IsKeyDown(KEY_D) || IsKeyDown(KEY_RIGHT)) ? 1 : 0; }
float AngleLerp(float a, float b, float t) {
  float d = std::fmod(b - a + 3 * kPi, 2 * kPi) - kPi;
  return a + d * t;
}
}  // namespace

V3 ClientGame::RenderFeet() const {
  float a = std::clamp(stepAccum_ / kTickDt, 0.0f, 1.0f);
  V3 p = prevPred_.pos + (pred_.pos - prevPred_.pos) * a;
  return p + smoothOffset_;
}

V3 ClientGame::EyePos() const { return RenderFeet() + V3{0, kEyeHeight, 0}; }

MoveMods ClientGame::Mods() const {
  MoveMods m;
  if (buffLeft_[BuffSpeed] > 0) m.speed = kSpeedBuff;
  if (buffLeft_[BuffJump] > 0) m.jump = kJumpBuff;
  if (buffLeft_[BuffFeather] > 0) m.maxFall = kFeatherFall;
  m.frozen = roundState_ == int(proto::RoundState::Countdown);
  m.noControl = myCtl_ == proto::CtlStagger || myCtl_ == proto::CtlRagdoll;
  if (myCtl_ == proto::CtlRagdoll) m.bounce = kRagdollBounce;
  m.pogo = HeldItem() == ItemPogo;
  if (OnSlime(pred_.pos)) m.traction = kSlimeTraction;
  return m;
}

bool ClientGame::OnSlime(const V3& feet) const {
  for (const auto& e : ents_) {
    if (e.kind != proto::EntSlime) continue;
    float dx = feet.x - e.pos.x, dz = feet.z - e.pos.z;
    if (dx * dx + dz * dz < e.r * e.r && std::fabs(feet.y - e.pos.y) < 1.2f) return true;
  }
  return false;
}

void ClientGame::HandleInput(float dt) {
  bool locked = platform::PointerLocked();
  Vector2 md = platform::TakeMouseDelta();
  if (locked && phase_ == Phase::Playing) {
    float sens = kMouseSens * platform::MouseSensitivity();
    yaw_ -= md.x * sens;
    pitch_ -= md.y * sens;
    tutLook_ += std::fabs(md.x * sens) + std::fabs(md.y * sens);
    pitch_ = std::clamp(pitch_, -1.54f, 1.54f);
    if (yaw_ > kPi) yaw_ -= 2 * kPi;
    if (yaw_ < -kPi) yaw_ += 2 * kPi;
  }
  if (IsKeyPressed(KEY_F3)) showDebug_ = !showDebug_;
  bool pageVote = false;
  bool pageYes = platform::TakeVoteRequest(pageVote) && pageVote;
  if (phase_ != Phase::Playing) return;

  // H: controls card; V: call a restart vote (or vote yes); Y / N answer an open vote
  if (IsKeyPressed(KEY_H)) controlsUntil_ = GetTime() < controlsUntil_ ? 0.0 : GetTime() + 30.0;
  bool liveRound = roundState_ == int(proto::RoundState::Live);
  // G: throw the held stack (it lands and anyone can walk over it to pick it up)
  if (IsKeyPressed(KEY_G) && alive_ && HeldItem() != ItemNone && roundState_ != int(proto::RoundState::Countdown)) {
    net_.Send("{\"t\":\"thr\"}");
    inv_[held_] = InvSlot{};
    invHoldUntil_ = GetTime() + 0.4;
    actionStart_ = GetTime();
    actionItem_ = ItemNone;
    Sfx(SfxThrow);
    ++tutThrows_;
  }
  if (voteLeft_ > 0) {
    if (IsKeyPressed(KEY_Y) || IsKeyPressed(KEY_V) || pageYes) SendVote(true);
    else if (IsKeyPressed(KEY_N)) SendVote(false);
  } else if (liveRound && (IsKeyPressed(KEY_V) || pageYes)) {
    SendVote(true);
  }

  // inventory slots 1..9 and mouse wheel
  int sel = held_;
  for (int i = 0; i < kInvSlots; ++i)
    if (IsKeyPressed(KeyboardKey(KEY_ONE + i))) sel = i;
  float wheel = locked ? GetMouseWheelMove() : 0;
  if (wheel < 0) sel = (sel + 1) % kInvSlots;
  if (wheel > 0) sel = (sel + kInvSlots - 1) % kInvSlots;
  if (sel != held_) {
    held_ = sel;
    equipTime_ = GetTime();
    actionStart_ = -10;
    net_.Send(proto::Encode(proto::Select{held_}));
  }

  if (!alive_) UpdateSpectator(dt);
  else if (locked) TryAction();
}

void ClientGame::UpdateSpectator(float dt) {
  if (!platform::PointerLocked()) return;
  V3 f = DirFromYawPitch(yaw_, pitch_), r = RightFlat(yaw_);
  V3 move = f * float(KeyFwd() - KeyBack()) + r * float(KeyRight() - KeyLeft());
  move.y += float((IsKeyDown(KEY_SPACE) ? 1 : 0) - (IsKeyDown(KEY_LEFT_SHIFT) ? 1 : 0));
  float speed = 18.0f;  // no Ctrl modifier: Ctrl+W would close the browser tab
  specPos_ += Norm(move) * (speed * dt);
  specPos_.x = std::clamp(specPos_.x, -90.0f, 90.0f);
  specPos_.y = std::clamp(specPos_.y, -5.0f, 80.0f);
  specPos_.z = std::clamp(specPos_.z, -90.0f, 90.0f);
}

void ClientGame::TryAction() {
  double now = GetTime();
  const int item = HeldItem();
  const bool frozen = roundState_ == int(proto::RoundState::Countdown);
  V3 eye = EyePos();
  V3 dir = DirFromYawPitch(yaw_, pitch_);
  auto sendUse = [&](double cd) {
    proto::Use u;
    u.slot = held_;
    u.yaw = yaw_;
    u.pitch = pitch_;
    net_.Send(proto::Encode(u));
    useReadyAt_ = now + cd;
    useCdLen_ = cd;
    actionStart_ = now;
    actionItem_ = item;
    switch (item) {
      case ItemPistol: Sfx(SfxPistol); break;
      case ItemBow: Sfx(SfxBow); break;
      case ItemGrenade: case ItemShockBomb: case ItemSnowball: case ItemWarpOrb:
      case ItemSlimeBall: case ItemGravityOrb: Sfx(SfxThrow); break;
      case ItemNone: case ItemSword: case ItemKnockStick: Sfx(SfxSwing, nullptr, 0.7f); break;
      default: break;
    }
  };
  auto consumeLocal = [&]() {  // the server does the same; its inventory is ignored briefly to avoid flicker
    if (--inv_[held_].count <= 0) inv_[held_] = InvSlot{};
    invHoldUntil_ = now + 0.4;
  };
  const bool lmbPressed = IsMouseButtonPressed(MOUSE_BUTTON_LEFT);
  const bool lmbDown = IsMouseButtonDown(MOUSE_BUTTON_LEFT);
  const bool anyPressed = lmbPressed || IsMouseButtonPressed(MOUSE_BUTTON_RIGHT);

  if (!frozen && now >= useReadyAt_) {
    switch (item) {
      case ItemNone:
        if (lmbDown) sendUse(kFistCooldown);
        break;
      case ItemSword:
        if (lmbDown) sendUse(kSwordCooldown);
        break;
      case ItemKnockStick:
        if (lmbDown) sendUse(kStickCooldown);
        break;
      case ItemPistol:
        if (lmbPressed) {
          sendUse(kPistolCooldown);
          consumeLocal();
          muzzleUntil_ = now + 0.05;
          // immediate local tracer (the server decides the actual hit)
          float maxT = kPistolRange;
          RayHit wh = world_.Raycast(eye, dir, kPistolRange);
          if (wh.hit) maxT = wh.dist;
          for (const auto& kv : remotes_) {
            const RemotePlayer& r = kv.second;
            if (!r.renderAlive) continue;
            float t = RayBox(eye, dir, PlayerBoxMin(r.pos), PlayerBoxMax(r.pos), maxT);
            if (t >= 0 && t < maxT) maxT = t;
          }
          V3 end = eye + dir * maxT;
          V3 muzzle = eye + RightFlat(yaw_) * 0.22f - V3{0, 0.18f, 0} + dir * 0.6f;
          fx_.Tracer({muzzle.x, muzzle.y, muzzle.z}, {end.x, end.y, end.z}, Color{255, 240, 160, 255});
        }
        break;
      case ItemGrenade:
      case ItemShockBomb:
      case ItemWarpOrb:
        if (lmbPressed) { sendUse(item == ItemGrenade ? 0.8 : kThrowCooldown); consumeLocal(); }
        break;
      case ItemSnowball:
        if (lmbDown) { sendUse(kThrowCooldown); consumeLocal(); }
        break;
      case ItemBow:
        if (lmbDown) { sendUse(kBowCooldown); consumeLocal(); }
        break;
      case ItemSlimeBall:
      case ItemGravityOrb:
        if (lmbPressed) { sendUse(kThrowCooldown); consumeLocal(); }
        break;
      case ItemGustCannon:
        if (lmbPressed && myCtl_ != proto::CtlRagdoll) { sendUse(kGustCooldown); consumeLocal(); }
        break;
      case ItemBubbleCannon:
        if (lmbPressed) { sendUse(kBubbleCooldown); consumeLocal(); }
        break;
      case ItemGravityGun:
        if (lmbPressed) {
          if (myGrab_ != 0) consumeLocal();  // the launch uses one charge; grabbing is free
          sendUse(kGravGunCooldown);
        }
        break;
      case ItemTowerCharge:
        if (lmbPressed && hasTarget_) { sendUse(0.5); consumeLocal(); }
        break;
      case ItemPogo:
      case ItemAirbag:
        break;  // equipment / passive
      case ItemShovel:
        break;  // digging is handled with the build requests below
      case ItemApple:
      case ItemMedkit:
        if (anyPressed) {
          if (hp_ < kMaxHealth) { sendUse(kHealCooldown); consumeLocal(); }
          else AddFeed("Already at full health", Color{180, 255, 180, 255});
        }
        break;
      default:
        if (GetItemInfo(item).cat == CatBuff && anyPressed) { sendUse(kPotionCooldown); consumeLocal(); }
        break;
    }
  }

  // Building. Clicks during the short build cooldown are buffered for 0.25 s instead of being dropped.
  // Right (or left) click places with blocks in hand; holding right keeps placing (fast bridging).
  // Middle click removes a player-built block whatever is held (the block comes back to the inventory).
  const bool blocks = PlacedCell(item) != 0;
  if (frozen) return;
  if (blocks && (IsMouseButtonPressed(MOUSE_BUTTON_RIGHT) || lmbPressed ||
                 (IsMouseButtonDown(MOUSE_BUTTON_RIGHT) && now >= buildReadyAt_ + 0.12)))
    placeQueuedUntil_ = now + 0.25;
  // Breaking takes time: hold left click with the shovel (terrain, built blocks, crates; not pillars), or hold
  // middle click with anything on a player-built block (twice as slow). Cracks grow on the block (DrawDigCracks).
  {
    const float digDt = float(std::min(0.1, now - digLastT_));
    digLastT_ = now;
    const bool shovelDig = item == ItemShovel && lmbDown && hasTarget_ && mineable_;
    const bool handDig = !shovelDig && IsMouseButtonDown(MOUSE_BUTTON_MIDDLE) && hasTarget_ && removable_;
    if (shovelDig || handDig) {
      if (!digActive_ || !(digCell_ == hitCell_)) { digCell_ = hitCell_; digProg_ = 0; }
      digActive_ = true;
      const uint8_t c = world_.Get(hitCell_.x, hitCell_.y, hitCell_.z);
      const float t = std::max(0.05f, DigTime(c) * (shovelDig || !IsBuiltBlock(c) ? 1.0f : 2.0f));
      if (now >= buildReadyAt_) digProg_ += digDt / t;
      Color dust = c == CellCrate ? Color{230, 180, 80, 255} : c == CellStone ? Color{150, 150, 155, 255}
                 : c == CellLeaves ? Color{90, 170, 70, 255} : IsBuiltBlock(c) ? Color{214, 160, 92, 255}
                                                                                : Color{140, 100, 70, 255};
      if (now - digTickT_ > 0.22) {             // chip sound + dust + a swing while holding
        digTickT_ = now;
        Sfx(SfxDig, nullptr, 0.35f);
        actionStart_ = now;
        actionItem_ = item;
        fx_.Burst({hitCell_.x + 0.5f, hitCell_.y + 0.9f, hitCell_.z + 0.5f}, dust, 4, 1.6f, 0.07f, 0.3f);
      }
      if (digProg_ >= 1.0f) {
        proto::Build b;
        b.place = false;
        b.cell = hitCell_;
        net_.Send(proto::Encode(b));
        digProg_ = 0;
        buildReadyAt_ = now + 0.05;
        fx_.Burst({hitCell_.x + 0.5f, hitCell_.y + 0.5f, hitCell_.z + 0.5f}, dust, 14, 3.2f, 0.12f, 0.55f);
      }
      return;
    }
    digActive_ = false;
    digProg_ = 0;
  }
  if (now >= buildReadyAt_) {
    if (now < placeQueuedUntil_ && blocks && hasTarget_ && placeValid_) {
      proto::Build b;
      b.place = true;
      b.cell = placeCell_;
      net_.Send(proto::Encode(b));
      consumeLocal();
      placeQueuedUntil_ = 0;
      buildReadyAt_ = now + kBuildCooldown + 0.02;
      actionStart_ = now;
      actionItem_ = item;
    }
  }
}

void ClientGame::UpdateBuildTarget() {
  hasTarget_ = placeValid_ = removable_ = mineable_ = false;
  if (phase_ != Phase::Playing || !alive_) return;  // computed for every item: middle click removes any time
  V3 eye = EyePos();
  V3 dir = DirFromYawPitch(yaw_, pitch_);
  RayHit h = world_.Raycast(eye, dir, kBuildRange);
  const int floorY = int(std::floor(pred_.pos.y + 0.01f)) - 1;  // cell layer the player stands on
  auto airNextToSolid = [&](int x, int y, int z) {
    return world_.InBounds(x, y, z) && !world_.Solid(x, y, z) &&
           (world_.Solid(x + 1, y, z) || world_.Solid(x - 1, y, z) || world_.Solid(x, y, z + 1) ||
            world_.Solid(x, y, z - 1));
  };
  if (h.hit && !(h.normal.x == 0 && h.normal.y == 0 && h.normal.z == 0)) {
    hasTarget_ = true;
    hitCell_ = h.cell;
    removable_ = IsBuiltBlock(world_.Get(h.cell.x, h.cell.y, h.cell.z));
    mineable_ = IsMineable(world_.Get(h.cell.x, h.cell.y, h.cell.z));
    placeCell_ = {h.cell.x + h.normal.x, h.cell.y + h.normal.y, h.cell.z + h.normal.z};
    // Edge bridging: aiming at the outer edge of the floor block you stand level with extends the floor outward
    // instead of stacking on top of it (a side face is not visible from above).
    // Rule: along the main horizontal look axis, if the next cell is air and the aim point is on the outer half
    // of the block, the preview moves to that next cell.
    if (h.normal.y == 1 && h.cell.y == floorY) {
      V3 p = eye + dir * h.dist;
      float fx = p.x - h.cell.x, fz = p.z - h.cell.z;
      int bx = 0, bz = 0;
      if (std::fabs(dir.x) >= std::fabs(dir.z)) {
        if (dir.x > 0 && fx > 0.5f) bx = 1;
        if (dir.x < 0 && fx < 0.5f) bx = -1;
      } else {
        if (dir.z > 0 && fz > 0.5f) bz = 1;
        if (dir.z < 0 && fz < 0.5f) bz = -1;
      }
      if ((bx || bz) && !world_.Solid(h.cell.x + bx, h.cell.y, h.cell.z + bz) &&
          !world_.Solid(h.cell.x + bx, h.cell.y + 1, h.cell.z + bz))
        placeCell_ = {h.cell.x + bx, h.cell.y, h.cell.z + bz};
    }
  } else if (dir.y < -0.15f) {
    // Looking down into the void past an edge: target the first floor-level air cell along the ray that
    // touches a solid block horizontally.
    for (float t = 0.5f; t <= kBuildRange; t += 0.1f) {
      V3 p = eye + dir * t;
      int cx = int(std::floor(p.x)), cy = int(std::floor(p.y)), cz = int(std::floor(p.z));
      if (cy < floorY) break;
      if (cy == floorY && airNextToSolid(cx, cy, cz)) {
        hasTarget_ = true;
        hitCell_ = {cx, cy - 1, cz};
        removable_ = false;
        placeCell_ = {cx, cy, cz};
        break;
      }
    }
    if (!hasTarget_) return;
  } else {
    return;
  }
  const CellPos& c = placeCell_;
  placeValid_ = world_.InBounds(c.x, c.y, c.z) && world_.Get(c.x, c.y, c.z) == CellAir &&
                Len(V3{c.x + 0.5f, c.y + 0.5f, c.z + 0.5f} - eye) <= kBuildRange + 0.9f;
  if (!placeValid_) return;
  // not inside any player (same test as the server)
  V3 bmn{float(c.x), float(c.y), float(c.z)}, bmx{c.x + 1.0f, c.y + 1.0f, c.z + 1.0f};
  auto overlaps = [&](const V3& feet) {
    V3 mn = PlayerBoxMin(feet), mx = PlayerBoxMax(feet);
    const float e = 0.01f;
    return bmn.x < mx.x - e && bmx.x > mn.x + e && bmn.y < mx.y - e && bmx.y > mn.y + e && bmn.z < mx.z - e &&
           bmx.z > mn.z + e;
  };
  if (overlaps(pred_.pos)) { placeValid_ = false; return; }
  for (const auto& kv : remotes_)
    if (kv.second.renderAlive && overlaps(kv.second.pos)) { placeValid_ = false; return; }
}

void ClientGame::FixedStep() {
  bool locked = platform::PointerLocked();
  PlayerInput in;
  in.seq = ++seq_;
  if (locked) {
    in.moveF = int8_t(KeyFwd() - KeyBack());
    in.moveR = int8_t(KeyRight() - KeyLeft());
    if (IsKeyDown(KEY_SPACE)) in.buttons |= BtnJump;
    if (IsKeyDown(KEY_LEFT_SHIFT) || IsKeyDown(KEY_RIGHT_SHIFT)) in.buttons |= BtnSprint;
  }
  in.yaw = yaw_;
  in.pitch = pitch_;
  prevPred_ = pred_;
  if (myCtl_ == proto::CtlBubble) {
    // in a bubble the server moves you: follow its latest position (the bubble is slow, this looks smooth)
    pred_.pos = pred_.pos + (serverPos_ - pred_.pos) * 0.25f;
    pred_.vel = {0, 0, 0};
    pred_.onGround = false;
  } else {
    StepPlayer(pred_, in, world_, kTickDt, Mods());
  }
  pending_.push_back(in);
  while (pending_.size() > 240) pending_.pop_front();  // ~4 s without acks: stop growing
  outBatch_.push_back(in);
  if (outBatch_.size() >= 2) {  // 30 messages per second, 2 inputs each
    proto::Inputs msg;
    msg.list.swap(outBatch_);
    net_.Send(proto::Encode(msg));
    msg.list.clear();
    outBatch_.swap(msg.list);   // hand the buffer back so it keeps its capacity
  }
  // footsteps, jump and landing sounds
  float hs = std::sqrt(pred_.vel.x * pred_.vel.x + pred_.vel.z * pred_.vel.z);
  if (pred_.onGround && !wasOnGround_ && prevPred_.vel.y < -6.0f) Sfx(SfxLand, nullptr, std::min(1.0f, -prevPred_.vel.y / 20.0f));
  if (!pred_.onGround && wasOnGround_ && pred_.vel.y > 1.0f) { Sfx(SfxJump, nullptr, 0.5f); ++tutJumps_; }
  wasOnGround_ = pred_.onGround;
  if (pred_.onGround && hs > 1.0f) {
    stepDist_ += hs * kTickDt;
    tutWalk_ += hs * kTickDt;
    if (stepDist_ > 2.1f) { stepDist_ = 0; Sfx(SfxStep, nullptr, 0.35f); }
  }
  // walking bob for the view model
  float target = pred_.onGround ? std::min(1.0f, hs / kWalkSpeed) : 0.0f;
  bobAmount_ += (target - bobAmount_) * 0.15f;
  bobPhase_ += hs * kTickDt * 1.6f;
}

void ClientGame::Reconcile(const proto::PlayerSnap& me, uint32_t ack) {
  haveServerState_ = true;
  if (!me.alive) {
    pred_.pos = me.pos;
    pred_.vel = me.vel;
    pred_.onGround = me.onGround;
    prevPred_ = pred_;
    smoothOffset_ = {};
    pending_.clear();
    return;
  }
  while (!pending_.empty() && pending_.front().seq <= ack) pending_.pop_front();
  myCtl_ = me.ctl;
  myGrab_ = me.grabbed;
  serverPos_ = me.pos;
  if (me.ctl == proto::CtlBubble) return;  // FixedStep follows serverPos_
  MoveState s;
  s.pos = me.pos;
  s.vel = me.vel;
  s.onGround = me.onGround;
  const MoveMods mods = Mods();
  for (const auto& in : pending_) StepPlayer(s, in, world_, kTickDt, mods);
  V3 err = pred_.pos - s.pos;
  float e = Len(err);
  lastCorrection_ = e;
  if (e < 0.0005f) {
    pred_.vel = s.vel;
    pred_.onGround = s.onGround;
    return;
  }
  if (e > 3.0f) smoothOffset_ = {};    // teleport-sized difference: snap
  else smoothOffset_ += err;           // keep the drawn position continuous, decay the offset
  prevPred_.pos -= err;                // shift the sub-step interpolation base the same way
  pred_ = s;
}

void ClientGame::InterpolateRemotes(float dt) {
  double rt = GetTime() - clockOffset_ - kInterpDelay;
  for (auto& kv : remotes_) {
    RemotePlayer& r = kv.second;
    r.hurt = std::max(0.0f, r.hurt - dt * 3);
    // ragdoll: blend in fast, tumble with the body's speed, blend out when it ends
    const float ragTarget = r.ctl == proto::CtlRagdoll ? 1.0f : 0.0f;
    r.ragAmt += (ragTarget - r.ragAmt) * std::min(1.0f, dt * (ragTarget > r.ragAmt ? 14.0f : 5.0f));
    if (r.ctl == proto::CtlRagdoll) r.tumble += dt * (3.0f + Len(r.vel) * 0.35f);
    else if (r.ragAmt < 0.02f) r.tumble = 0;
    V3 old = r.pos;
    if (r.sampleCount > 0) {
      // find samples a (<= rt) and b (> rt) in time order
      const RemoteSample* a = nullptr;
      const RemoteSample* b = nullptr;
      for (int i = 0; i < r.sampleCount; ++i) {
        const RemoteSample& s = r.samples[(r.sampleHead - r.sampleCount + i + 32) % 16];
        if (s.t <= rt) a = &s;
        else if (!b) b = &s;
      }
      if (a && b) {
        float t = float((rt - a->t) / std::max(1e-6, b->t - a->t));
        if (Len(b->pos - a->pos) > 4.0f) t = t < 0.5f ? 0 : 1;  // respawn teleport: no sliding
        r.pos = a->pos + (b->pos - a->pos) * t;
        r.yaw = AngleLerp(a->yaw, b->yaw, t);
        r.pitch = a->pitch + (b->pitch - a->pitch) * t;
        r.renderAlive = t < 0.5f ? a->alive : b->alive;
      } else {
        const RemoteSample* s = a ? a : b;
        r.pos = s->pos;
        r.yaw = s->yaw;
        r.pitch = s->pitch;
        r.renderAlive = s->alive;
      }
    }
    V3 d = r.pos - old;
    float hs = dt > 0 ? std::sqrt(d.x * d.x + d.z * d.z) / dt : 0;
    if (hs > 20) hs = 0;
    r.walkAmount += (std::min(1.0f, hs / kWalkSpeed) - r.walkAmount) * std::min(1.0f, dt * 10);
    r.walkPhase += hs * dt * 2.2f;
  }
}

void ClientGame::SendVote(bool yes) {
  net_.Send(proto::Encode(proto::Vote{yes}));
}

}  // namespace bf

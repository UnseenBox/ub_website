// Using the held item: punches and melee weapons, pistol, throwables, healing and potions.
#include <algorithm>
#include <cmath>
#include "game_server.h"

namespace bf {

namespace {
V3 ClosestPointOnBox(const V3& p, const V3& mn, const V3& mx) {
  return {std::clamp(p.x, mn.x, mx.x), std::clamp(p.y, mn.y, mx.y), std::clamp(p.z, mn.z, mx.z)};
}
// Server-side cooldowns are a little shorter than the client's so network jitter never drops a legit use.
constexpr float kCdTolerance = 0.85f;
}  // namespace

void GameServer::ConsumeHeld(ServerPlayer& p, int n) {
  InvSlot& sl = p.inv[p.held];
  sl.count -= n;
  if (sl.count <= 0) sl = InvSlot{};
}

void GameServer::HandleUse(ServerPlayer& p, const proto::Use& m) {
  if (!p.alive || m.slot != p.held || p.useCd > 0) return;
  if (state_ == proto::RoundState::Countdown) return;
  V3 dir = DirFromYawPitch(m.yaw, m.pitch);
  if (!Finite(dir)) return;
  const int item = p.HeldItem();
  const ItemInfo& info = GetItemInfo(item);
  if (item > ItemNone && item < 64) p.itemMask |= 1ull << item;
  switch (item) {
    case ItemNone:
    case ItemSword:
    case ItemKnockStick:
      Melee(p, dir, item);
      return;
    case ItemPistol:
      PistolShot(p, dir);
      return;
    case ItemBow:
      Throw(p, dir, item);  // an arrow is a fast projectile
      return;
    case ItemShovel:
      return;               // the shovel digs through build requests
    case ItemGrenade:
    case ItemShockBomb:
    case ItemSnowball:
    case ItemWarpOrb:
    case ItemSlimeBall:
    case ItemGravityOrb:
      Throw(p, dir, item);
      return;
    case ItemGustCannon:
      if (p.ctl == proto::CtlRagdoll) return;
      UseGust(p, dir);
      ConsumeHeld(p);
      p.useCd = kGustCooldown * kCdTolerance;
      return;
    case ItemBubbleCannon:
      UseBubble(p, dir);
      ConsumeHeld(p);
      p.useCd = kBubbleCooldown * kCdTolerance;
      return;
    case ItemGravityGun:
      UseGravityGun(p, dir);
      return;
    case ItemTowerCharge:
      UseTowerCharge(p, dir);
      return;
    case ItemPogo:
    case ItemAirbag:
    case ItemBlocks:
    case ItemReinforced:
    case ItemAnchor:
      return;               // equipment / passive / placed through build requests
    case ItemApple:
    case ItemMedkit: {
      if (p.hp >= kMaxHealth) return;  // do not waste it
      int amount = std::min(item == ItemApple ? kAppleHeal : kMedkitHeal, kMaxHealth - p.hp);
      p.hp += amount;
      p.useCd = kHealCooldown * kCdTolerance;
      ConsumeHeld(p);
      proto::EventMsg e;
      e.kind = proto::EventKind::Heal;
      e.a = p.id;
      e.n = amount;
      e.w = item;
      Event(e);
      return;
    }
    default:
      if (info.cat == CatBuff && info.buff >= 0) {
        p.buffs[info.buff] = kBuffTime;
        p.useCd = kPotionCooldown * kCdTolerance;
        ConsumeHeld(p);
        proto::EventMsg e;
        e.kind = proto::EventKind::BuffOn;
        e.a = p.id;
        e.b = info.buff;
        Event(e);
      }
      return;  // blocks are placed with the build message
  }
}

void GameServer::Melee(ServerPlayer& p, const V3& dir, int item) {
  int dmg = kFistDamage;
  float range = kFistRange, cd = kFistCooldown, kh = kFistKnockH, kv = kFistKnockV;
  if (item == ItemSword) { dmg = kSwordDamage; range = kSwordRange; cd = kSwordCooldown; kh = kSwordKnockH; kv = kSwordKnockV; }
  if (item == ItemKnockStick) { dmg = kStickDamage; range = kStickRange; cd = kStickCooldown; kh = kStickKnockH; kv = kStickKnockV; }
  if (p.buffs[BuffStrength] > 0) {
    dmg = int(std::lround(dmg * kStrengthDamage));
    kh *= kStrengthKnock;
    kv *= kStrengthKnock;
  }
  p.useCd = cd * kCdTolerance;
  proto::EventMsg sw;
  sw.kind = proto::EventKind::Swing;
  sw.a = p.id;
  sw.w = item;
  Event(sw);

  V3 eye = Eye(p);
  const float cosCone = std::cos(kMeleeConeDeg * kPi / 180.0f);
  ServerPlayer* best = nullptr;
  float bestDist = 1e9f;
  V3 bestPoint;
  for (auto& kv2 : players_) {
    ServerPlayer& t = kv2.second;
    if (t.id == p.id || !t.joined || !t.alive) continue;
    V3 mn = PlayerBoxMin(t.move.pos), mx = PlayerBoxMax(t.move.pos);
    V3 cp = ClosestPointOnBox(eye, mn, mx);
    float d = Len(cp - eye);
    if (d > range) continue;
    V3 center = t.move.pos + V3{0, kPlayerHeight * 0.5f, 0};
    V3 to = Norm(center - eye);
    bool inCone = Dot(to, dir) >= cosCone || RayBox(eye, dir, mn, mx, range) >= 0;
    if (!inCone) continue;
    RayHit wall = world_.Raycast(eye, to, Len(center - eye));
    if (wall.hit && wall.dist < d - 0.05f) continue;  // a block is in the way
    if (d < bestDist) { bestDist = d; best = &t; bestPoint = cp; }
  }
  if (!best) return;
  V3 flat = best->move.pos - p.move.pos;
  flat.y = 0;
  flat = Len(flat) > 1e-3f ? Norm(flat) : ForwardFlat(p.yaw);
  V3 knock = flat * kh + V3{0, kv, 0};
  Damage(*best, p.id, dmg, item, bestPoint, knock);
}

void GameServer::PistolShot(ServerPlayer& p, const V3& dir) {
  p.useCd = kPistolCooldown * kCdTolerance;
  ConsumeHeld(p);
  V3 eye = Eye(p);
  float maxT = kPistolRange;
  RayHit wall = world_.Raycast(eye, dir, kPistolRange);
  if (wall.hit) maxT = wall.dist;
  ServerPlayer* best = nullptr;
  float bestT = maxT;
  for (auto& kv : players_) {
    ServerPlayer& t = kv.second;
    if (t.id == p.id || !t.joined || !t.alive) continue;
    float tt = RayBox(eye, dir, PlayerBoxMin(t.move.pos), PlayerBoxMax(t.move.pos), bestT);
    if (tt >= 0 && tt < bestT) { bestT = tt; best = &t; }
  }
  V3 end = eye + dir * bestT;
  proto::EventMsg e;
  e.kind = proto::EventKind::Shot;
  e.a = p.id;
  e.b = best ? best->id : -1;
  e.n = (!best && wall.hit) ? 1 : 0;  // 1 = impact on a block
  e.p = eye;
  e.q = end;
  Event(e);
  if (best) Damage(*best, p.id, kPistolDamage, ItemPistol, end, dir * kPistolKnock + V3{0, 1.0f, 0});
}

void GameServer::Throw(ServerPlayer& p, const V3& dir, int item) {
  if (int(projectiles_.size()) >= kMaxProjectiles) return;
  float cd = item == ItemGrenade ? 0.8f : (item == ItemBow ? kBowCooldown : kThrowCooldown);
  p.useCd = cd * kCdTolerance;
  ConsumeHeld(p);
  Projectile g;
  g.id = nextProjectileId_++;
  g.kind = item;
  g.owner = p.id;
  g.pos = Eye(p) + dir * 0.5f;
  // Do not spawn inside a block (e.g. throwing point-blank at a wall).
  V3 h{kProjectileHalf, kProjectileHalf, kProjectileHalf};
  if (world_.BoxOverlapsSolid(g.pos - h, g.pos + h)) g.pos = Eye(p);
  float speed = kGrenadeThrowSpeed;
  if (item == ItemShockBomb) speed = kShockThrowSpeed;
  if (item == ItemSnowball) speed = kSnowballSpeed;
  if (item == ItemWarpOrb) speed = kWarpSpeed;
  if (item == ItemBow) speed = kArrowSpeed;
  if (item == ItemSlimeBall) speed = kSlimeSpeed;
  if (item == ItemGravityOrb) speed = kOrbSpeed;
  if (item == ItemSlimeBall) g.gravity = kSlimeGravity;
  g.vel = dir * speed + V3{0, item == ItemBow ? 0.5f : 3.0f, 0} + p.move.vel * 0.5f;
  projectiles_.push_back(g);
  proto::EventMsg e;
  e.kind = proto::EventKind::Throw;
  e.a = p.id;
  e.w = item;
  e.p = g.pos;
  Event(e);
}

}  // namespace bf

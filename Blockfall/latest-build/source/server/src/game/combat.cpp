// Damage, knockback and kills. All validation happens on the server.
#include <algorithm>
#include <cmath>
#include "game_server.h"

namespace bf {

void GameServer::Damage(ServerPlayer& v, int attackerId, int dmg, int cause, const V3& point, const V3& knock) {
  if (!v.alive || v.spawnProtect > 0 || dmg <= 0) return;
  if (state_ == proto::RoundState::Countdown) return;
  if (v.buffs[BuffShield] > 0) dmg = std::max(1, int(std::lround(dmg * kShieldFactor)));
  v.hp -= dmg;
  // Knockback replaces horizontal velocity and lifts the target so it carries in the air.
  if (Len(knock) > 0.01f) {
    if (v.ctl == proto::CtlBubble)  // a hit pops the bubble you ride
      for (auto& b : bubbles_) if (b.id == v.rideBubble) { PopBubble(b); break; }
    v.move.vel.x = knock.x;
    v.move.vel.z = knock.z;
    v.move.vel.y = std::max(v.move.vel.y, knock.y);
    if (knock.y > 0) v.move.onGround = false;
    KnockReaction(v, Len(knock));
  }
  if (attackerId >= 0 && attackerId != v.id) {
    v.lastAttacker = attackerId; v.lastAttackerAge = 0;
    CountPush(attackerId, Len(knock));
  }
  proto::EventMsg e;
  e.kind = proto::EventKind::Hit;
  e.a = attackerId;
  e.b = v.id;
  e.n = dmg;
  e.w = cause;
  e.p = point;
  e.q = knock;
  Event(e);
  if (v.hp <= 0) Kill(v, attackerId, cause);
}

void GameServer::KnockReaction(ServerPlayer& v, float k) {
  if (v.ctl == proto::CtlBubble) return;
  if (k >= kRagdollKnock) {
    if (v.ctl != proto::CtlRagdoll) {
      proto::EventMsg e;
      e.kind = proto::EventKind::Ragdoll;
      e.a = v.id;
      e.p = v.move.pos;
      Event(e);
    }
    v.ctl = proto::CtlRagdoll;
    v.ctlTime = 0;
  } else if (k >= kStaggerKnock && v.ctl == proto::CtlNormal) {
    v.ctl = proto::CtlStagger;
    v.ctlTime = 0;
  }
}

void GameServer::Push(ServerPlayer& v, int attackerId, const V3& imp) {
  if (!v.alive || state_ == proto::RoundState::Countdown) return;
  if (v.ctl == proto::CtlBubble) return;  // the bubble takes the push (see UseGust)
  v.move.vel = v.move.vel + imp;
  float h = std::sqrt(v.move.vel.x * v.move.vel.x + v.move.vel.z * v.move.vel.z);
  if (h > 28.0f) { v.move.vel.x *= 28.0f / h; v.move.vel.z *= 28.0f / h; }
  if (v.move.vel.y > 16.0f) v.move.vel.y = 16.0f;
  if (imp.y > 0) v.move.onGround = false;
  if (attackerId >= 0 && attackerId != v.id) {
    v.lastAttacker = attackerId; v.lastAttackerAge = 0;
    CountPush(attackerId, Len(imp));
  }
  KnockReaction(v, Len(imp));
}

void GameServer::CountPush(int attackerId, float strength) {
  if (strength < 4.0f || state_ != proto::RoundState::Live) return;
  ServerPlayer* a = Find(attackerId);
  if (!a || roundTime_ - a->lastPushT < 0.4f) return;   // one gust that hits twice counts once
  a->lastPushT = roundTime_;
  ++a->stat[StatPushes];
}

void GameServer::Kill(ServerPlayer& v, int killerId, int cause) {
  if (!v.alive) return;
  v.hp = 0;
  v.alive = false;
  v.respawnTimer = kRespawnDelay;  // only used during warm-up
  v.deadTime = 0;
  v.move.vel = {0, 0, 0};
  v.ctl = proto::CtlNormal;
  v.grabbed = 0;
  if (v.rideBubble >= 0)
    for (auto& b : bubbles_) if (b.rider == v.id) b.rider = -1;
  v.rideBubble = -1;
  for (auto& b : v.buffs) b = 0;
  if (!training_) SpillInventory(v);   // the eliminated player's items fall where they died
  for (auto& sl : v.inv) sl = InvSlot{};
  ++v.deaths;
  ServerPlayer* killer = (killerId >= 0 && killerId != v.id) ? Find(killerId) : nullptr;
  if (killer) { ++killer->kills; ++killer->stat[StatKills]; }
  // tombstone where the victim fell: the KILLER's equipped tombstone; no credited killer (gas, void with nobody
  // to blame, self) = the environmental marker (n = -1)
  if (!training_) {
    proto::EventMsg t;
    t.kind = proto::EventKind::Tombstone;
    t.a = killer ? killer->id : -1;
    t.b = v.id;
    t.n = killer ? killer->look.Cos(CosTomb) : -1;
    t.p = v.move.pos.y > kVoidY + 6.0f ? v.move.pos : v.lastGround;
    Event(t);
  }
  proto::EventMsg e;
  e.kind = proto::EventKind::Kill;
  e.a = killerId;
  e.b = v.id;
  e.w = cause;
  e.p = v.move.pos;
  Event(e);
}

}  // namespace bf

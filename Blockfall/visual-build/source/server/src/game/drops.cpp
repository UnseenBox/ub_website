// Dropped items: thrown with G (the whole held stack) or spilled by an eliminated player.
// They fall, land on blocks and wait; any living player who walks over one picks it up (what does not fit stays).
// A freshly thrown item that hits another player pushes them.
#include <algorithm>
#include <cmath>
#include "game_server.h"

namespace bf {

void GameServer::SpawnDrop(int item, int count, const V3& pos, const V3& vel, int owner) {
  if (item <= ItemNone || item >= ItemCount || count <= 0 || !Finite(pos)) return;
  if (int(drops_.size()) >= kMaxDrops) drops_.erase(drops_.begin());   // oldest goes first
  DroppedItem d;
  d.id = nextObjId_++;
  d.item = item;
  d.count = count;
  d.pos = pos;
  d.vel = vel;
  d.owner = owner;
  drops_.push_back(d);
}

void GameServer::ThrowHeld(ServerPlayer& p) {
  if (!p.alive || p.ctl == proto::CtlRagdoll || state_ == proto::RoundState::Countdown) return;
  InvSlot& sl = p.inv[p.held];
  if (sl.count <= 0 || sl.item == ItemNone) return;
  const int item = sl.item, count = sl.count;
  sl = InvSlot{};
  if (item == ItemGravityGun) p.grabbed = 0;
  V3 dir = DirFromYawPitch(p.yaw, p.pitch);
  SpawnDrop(item, count, Eye(p) + dir * 0.6f - V3{0, 0.25f, 0}, dir * kDropThrowSpeed + V3{0, 2.5f, 0} + p.move.vel * 0.5f,
            p.id);
}

void GameServer::SpillInventory(ServerPlayer& v) {
  if (v.move.pos.y < -4.0f) return;                 // fell into the void: the items are gone too
  int k = 0;
  for (auto& sl : v.inv) {
    if (sl.count <= 0 || sl.item == ItemNone) continue;
    float a = float(k++) * 2.4f;
    SpawnDrop(sl.item, sl.count, v.move.pos + V3{0, 1.0f, 0}, V3{std::cos(a) * 2.5f, 4.0f, std::sin(a) * 2.5f}, -1);
  }
}

static int CountOf(const ServerPlayer& p, int item) {
  int n = 0;
  for (const auto& sl : p.inv) if (sl.count > 0 && sl.item == item) n += sl.count;
  return n;
}

void GameServer::SimulateDrops() {
  const float dt = kTickDt;
  auto solid = [&](const V3& q) { return world_.Solid(int(std::floor(q.x)), int(std::floor(q.y)), int(std::floor(q.z))); };
  for (auto& d : drops_) {
    d.age += dt;
    if (!d.rest) {
      d.vel.y -= 20.0f * dt;
      d.vel.y = std::max(d.vel.y, -30.0f);
      // axis by axis; the item is a point 0.2 above its bottom
      V3 n = d.pos;
      n.x += d.vel.x * dt;
      if (solid(n)) { n.x = d.pos.x; d.vel.x *= -0.3f; }
      n.z += d.vel.z * dt;
      if (solid(n)) { n.z = d.pos.z; d.vel.z *= -0.3f; }
      n.y += d.vel.y * dt;
      if (solid(n - V3{0, 0.2f, 0})) {
        if (d.vel.y < 0) {
          n.y = std::floor(n.y - 0.2f) + 1.2f;        // sit on the block top
          d.vel.x *= 0.5f; d.vel.z *= 0.5f;
          if (std::fabs(d.vel.y) < 4.0f) { d.vel = {0, 0, 0}; d.rest = true; }
          else d.vel.y *= -0.25f;
        } else { n.y = d.pos.y; d.vel.y = 0; }
      }
      d.pos = n;
      // a thrown item hits players on its way
      float sp = Len(d.vel);
      if (d.owner >= 0 && d.age < 1.2f && sp > 6.0f && !d.hitDone)
        for (auto& kv : players_) {
          ServerPlayer& t = kv.second;
          if (!t.alive || t.id == d.owner) continue;
          if (Len(t.move.pos + V3{0, 0.9f, 0} - d.pos) > 0.8f) continue;
          V3 dir = d.vel * (1.0f / sp);
          Push(t, d.owner, V3{dir.x * kDropHitKnock, 2.5f, dir.z * kDropHitKnock});
          d.vel = d.vel * -0.2f;
          d.hitDone = true;
          break;
        }
    } else if (!solid(d.pos - V3{0, 0.25f, 0})) {
      d.rest = false;                                 // the block under it is gone
    }
    // pick up
    const float delay = d.owner >= 0 ? kDropDelay : 0.2f;
    for (auto& kv : players_) {
      if (d.count <= 0) break;
      ServerPlayer& p = kv.second;
      if (!p.joined || !p.alive) continue;
      if (d.age < (p.id == d.owner ? kDropOwnerDelay : delay)) continue;
      if (Len(p.move.pos + V3{0, 0.8f, 0} - d.pos) > kDropPickupRange) continue;
      int before = CountOf(p, d.item);
      AddItem(p, d.item, d.count);
      int got = CountOf(p, d.item) - before;
      if (got <= 0) continue;
      d.count -= got;
      ++p.stat[StatPickups];
      proto::EventMsg e;
      e.kind = proto::EventKind::Pickup;
      e.a = p.id;
      e.b = d.item;
      e.n = got;
      e.p = d.pos;
      Event(e);
    }
  }
  drops_.erase(std::remove_if(drops_.begin(), drops_.end(),
                              [](const DroppedItem& d) { return d.count <= 0 || d.age > kDropLife || d.pos.y < -40.0f; }),
               drops_.end());
}

}  // namespace bf

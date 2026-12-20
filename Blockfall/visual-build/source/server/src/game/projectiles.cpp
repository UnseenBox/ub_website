// Server-simulated thrown items: grenades (bounce + fuse), shock bombs, snowballs and warp orbs (impact).
#include <algorithm>
#include <cmath>
#include "game_server.h"

namespace bf {

namespace {
float GravityFor(int kind) {
  if (kind == ItemSnowball) return kSnowballGravity;
  if (kind == ItemBow) return kArrowGravity;
  return kGrenadeGravity;
}
bool BoxesOverlap(const V3& amn, const V3& amx, const V3& bmn, const V3& bmx) {
  return amn.x < bmx.x && amx.x > bmn.x && amn.y < bmx.y && amx.y > bmn.y && amn.z < bmx.z && amx.z > bmn.z;
}
}  // namespace

void GameServer::SimulateProjectiles() {
  const V3 h{kProjectileHalf, kProjectileHalf, kProjectileHalf};
  for (size_t i = 0; i < projectiles_.size();) {
    Projectile& g = projectiles_[i];
    g.age += kTickDt;
    if (g.kind == ItemTowerCharge) {  // planted: stays on its block, falls when the block is gone
      if (g.stuck && !world_.Solid(g.stuckCell.x, g.stuckCell.y, g.stuckCell.z)) g.stuck = false;
      if (!g.stuck) {
        g.vel.y = std::max(g.vel.y - kGrenadeGravity * kTickDt, -kMaxFallSpeed);
        V3 np = g.pos + g.vel * kTickDt;
        CellPos below{int(std::floor(np.x)), int(std::floor(np.y - 0.15f)), int(std::floor(np.z))};
        if (world_.Solid(below.x, below.y, below.z)) {
          g.vel = {0, 0, 0};
          g.stuck = true;
          g.stuckCell = below;
        } else {
          g.pos = np;
        }
      }
      if (g.age >= kChargeFuse) {
        Projectile copy = g;
        projectiles_.erase(projectiles_.begin() + long(i));
        Explode(copy);
        continue;
      }
      if (g.pos.y < kVoidY - 60.0f) { projectiles_.erase(projectiles_.begin() + long(i)); continue; }
      ++i;
      continue;
    }
    g.vel.y = std::max(g.vel.y - (g.gravity > 0 ? g.gravity : GravityFor(g.kind)) * kTickDt, -kMaxFallSpeed);
    const bool bouncy = g.kind == ItemGrenade;

    // axis-separated move; grenades bounce, the other kinds stop at the first block they touch
    float* pp = &g.pos.x;
    float* pv = &g.vel.x;
    bool bounced = false, hitBlock = false;
    for (int a = 0; a < 3 && !hitBlock; ++a) {
      float old = pp[a];
      pp[a] += pv[a] * kTickDt;
      if (world_.BoxOverlapsSolid(g.pos - h, g.pos + h)) {
        pp[a] = old;
        if (bouncy) {
          pv[a] = -pv[a] * kGrenadeBounce;
          bounced = true;
          if (a == 1 && std::fabs(pv[a]) < 1.0f) pv[a] = 0;  // come to rest on the ground
        } else {
          hitBlock = true;
        }
      }
    }
    if (bounced) {  // friction on contact so grenades settle instead of rolling off edges
      g.vel.x *= 0.6f;
      g.vel.z *= 0.6f;
    }

    // impact kinds also stop on players (not on the thrower during the first moments)
    ServerPlayer* hitPlayer = nullptr;
    if (!bouncy && !hitBlock) {
      for (auto& kv : players_) {
        ServerPlayer& t = kv.second;
        if (!t.joined || !t.alive || (t.id == g.owner && g.age < 0.3f)) continue;
        if (BoxesOverlap(g.pos - h, g.pos + h, PlayerBoxMin(t.move.pos), PlayerBoxMax(t.move.pos))) {
          hitPlayer = &t;
          break;
        }
      }
    }

    if (hitBlock || hitPlayer) {
      Projectile copy = g;
      projectiles_.erase(projectiles_.begin() + long(i));
      Impact(copy, copy.pos, hitPlayer);
      continue;
    }
    if (bouncy && g.age >= kGrenadeFuse) {
      Projectile copy = g;
      projectiles_.erase(projectiles_.begin() + long(i));
      Explode(copy);
      continue;
    }
    // Lost in the void (grenades still explode at fuse end so everyone sees the blast).
    if (g.pos.y < kVoidY - 60.0f || g.age > 12.0f) {
      projectiles_.erase(projectiles_.begin() + long(i));
      continue;
    }
    ++i;
  }
}

void GameServer::Impact(const Projectile& g, const V3& point, ServerPlayer* hitPlayer) {
  switch (g.kind) {
    case ItemShockBomb:
      Explode(g);
      break;
    case ItemSnowball: {
      proto::EventMsg e;
      e.kind = proto::EventKind::Splash;
      e.a = g.owner;
      e.p = point;
      Event(e);
      if (hitPlayer) {
        V3 flat{g.vel.x, 0, g.vel.z};
        flat = Len(flat) > 1e-3f ? Norm(flat) : V3{0, 0, 0};
        V3 knock = flat * kSnowballKnockH + V3{0, kSnowballKnockV, 0};
        Damage(*hitPlayer, g.owner, kSnowballDamage, ItemSnowball, point, knock);
      }
      break;
    }
    case ItemBow:
      if (hitPlayer) {
        V3 flat{g.vel.x, 0, g.vel.z};
        flat = Len(flat) > 1e-3f ? Norm(flat) : V3{0, 0, 0};
        Damage(*hitPlayer, g.owner, kArrowDamage, ItemBow, point, flat * kArrowKnock + V3{0, 2.0f, 0});
      }
      break;
    case ItemSlimeBall:
      if (hitPlayer) {
        V3 flat{g.vel.x, 0, g.vel.z};
        flat = Len(flat) > 1e-3f ? Norm(flat) : V3{0, 0, 0};
        Push(*hitPlayer, g.owner, flat * 4.0f + V3{0, 2.0f, 0});
        AddSlime(hitPlayer->move.pos);
      } else {
        AddSlime(point - Norm(g.vel) * 0.2f);
      }
      break;
    case ItemGravityOrb: {
      if (fields_.size() >= 6) fields_.erase(fields_.begin());
      GravField f;
      f.id = nextObjId_++;
      f.owner = g.owner;
      f.pos = point - Norm(g.vel) * 0.3f + V3{0, 1.2f, 0};
      f.left = kOrbTime;
      fields_.push_back(f);
      proto::EventMsg e;
      e.kind = proto::EventKind::Orb;
      e.a = g.owner;
      e.p = f.pos;
      Event(e);
      // the orb tears loose up to 6 plain built blocks nearby: they become debris pulled into the field
      std::vector<CellPos> removed;
      const int r = 4;
      const int cx = int(std::floor(f.pos.x)), cy = int(std::floor(f.pos.y)), cz = int(std::floor(f.pos.z));
      for (int y = cy - r; y <= cy + r && removed.size() < 6; ++y)
        for (int z = cz - r; z <= cz + r && removed.size() < 6; ++z)
          for (int x = cx - r; x <= cx + r && removed.size() < 6; ++x) {
            if (world_.Get(x, y, z) != CellBuilt) continue;
            if (int(projectiles_.size()) >= kMaxProjectiles) break;
            removed.push_back({x, y, z});
            Projectile d;
            d.id = nextProjectileId_++;
            d.kind = ItemGravityGun;
            d.owner = g.owner;
            d.block = CellBuilt;
            d.pos = {x + 0.5f, y + 0.5f, z + 0.5f};
            d.vel = {0, 3.0f, 0};
            d.gravity = 2.0f;
            projectiles_.push_back(d);
          }
      if (!removed.empty()) RemoveBlocks(removed);
      break;
    }
    case ItemGravityGun: {  // a launched block (or orb debris)
      float speed = Len(g.vel);
      if (hitPlayer) {
        if (speed > 7.0f) {
          V3 dir = Norm(g.vel);
          float f = std::min(1.0f, speed / kLaunchSpeed);
          Damage(*hitPlayer, g.owner, std::max(4, int(std::lround(kLaunchDamage * f))), ItemGravityGun, point,
                 V3{dir.x, 0, dir.z} * (kLaunchKnock * f) + V3{0, 5.0f, 0});
        }
        break;  // the block shatters on the player
      }
      // hit a block: a fast block knocks a built block out; then it settles as a loose block if there is room
      V3 dir = speed > 1e-3f ? g.vel * (1.0f / speed) : V3{0, -1, 0};
      V3 ahead = point + dir * 0.35f;
      CellPos hc{int(std::floor(ahead.x)), int(std::floor(ahead.y)), int(std::floor(ahead.z))};
      if (speed > 14.0f && IsBuiltBlock(world_.Get(hc.x, hc.y, hc.z)) && HitBlock(hc, 2)) RemoveBlocks({hc});
      CellPos rest{int(std::floor(point.x)), int(std::floor(point.y)), int(std::floor(point.z))};
      if (world_.Get(rest.x, rest.y, rest.z) == CellAir && world_.BuiltCount() < kMaxBuiltBlocks) {
        bool support = false;
        static const int D[6][3] = {{1,0,0},{-1,0,0},{0,1,0},{0,-1,0},{0,0,1},{0,0,-1}};
        for (auto& d : D) support = support || world_.Solid(rest.x + d[0], rest.y + d[1], rest.z + d[2]);
        bool inPlayer = false;
        V3 bmn{float(rest.x), float(rest.y), float(rest.z)}, bmx = bmn + V3{1, 1, 1};
        for (auto& kv : players_) {
          const ServerPlayer& t = kv.second;
          if (t.joined && t.alive && BoxesOverlap(bmn, bmx, PlayerBoxMin(t.move.pos), PlayerBoxMax(t.move.pos))) inPlayer = true;
        }
        if (support && !inPlayer) {
          world_.AdjustBuiltCount(1);
          SetCell(rest.x, rest.y, rest.z, uint8_t(g.block ? g.block : CellBuilt));
        }
      }
      break;
    }
    case ItemWarpOrb:
      if (ServerPlayer* o = Find(g.owner))
        if (o->alive) WarpTo(*o, point - Norm(g.vel) * 0.45f);
      break;
    default:
      break;
  }
}

void GameServer::WarpTo(ServerPlayer& p, const V3& point) {
  // Find a free standing spot at or just above the landing point.
  const float tries[] = {0.0f, 1.0f, 2.0f, -1.0f, 3.0f};
  for (float dy : tries) {
    V3 feet{point.x, std::floor(point.y) + dy, point.z};
    if (world_.BoxOverlapsSolid(PlayerBoxMin(feet), PlayerBoxMax(feet))) continue;
    proto::EventMsg e;
    e.kind = proto::EventKind::Warp;
    e.a = p.id;
    e.p = p.move.pos;
    e.q = feet;
    p.move.pos = feet;
    p.move.vel = {0, 0, 0};
    p.move.onGround = false;
    p.fallStartY = feet.y;  // a warp is never a fall
    Event(e);
    return;
  }
}

void GameServer::Explode(const Projectile& g) {
  const bool shock = g.kind == ItemShockBomb;
  const bool charge = g.kind == ItemTowerCharge;
  const float radius = shock ? kShockRadius : charge ? kChargePlayerRadius : kGrenadeRadius;
  if (charge) {
    proto::EventMsg c;
    c.kind = proto::EventKind::Charge;
    c.a = g.owner;
    c.n = 1;
    c.p = g.pos;
    Event(c);
  }
  proto::EventMsg e;
  e.kind = proto::EventKind::Boom;
  e.a = g.owner;
  e.w = g.kind;
  e.p = g.pos;
  Event(e);
  for (auto& kv : players_) {
    ServerPlayer& t = kv.second;
    if (!t.joined || !t.alive) continue;
    V3 mn = PlayerBoxMin(t.move.pos), mx = PlayerBoxMax(t.move.pos);
    V3 cp{std::clamp(g.pos.x, mn.x, mx.x), std::clamp(g.pos.y, mn.y, mx.y), std::clamp(g.pos.z, mn.z, mx.z)};
    float d = Len(cp - g.pos);
    if (d >= radius) continue;
    float f = 1.0f - d / radius;
    int dmg = shock ? std::max(3, int(std::lround(kShockDamage * f)))
              : charge ? std::max(5, int(std::lround(kChargeDamage * f)))
                       : std::max(5, int(std::lround(kGrenadeMaxDamage * f)));
    V3 center = t.move.pos + V3{0, kPlayerHeight * 0.5f, 0};
    V3 dir = center - g.pos;
    dir.y = std::max(dir.y, 0.0f) + 0.6f;  // always push upward a bit
    dir = Norm(dir);
    float knock = shock ? kShockKnock * (0.5f + 0.5f * f)
                  : charge ? kChargeKnock * (0.5f + 0.5f * f) : kGrenadeKnock * (0.4f + 0.6f * f);
    Damage(t, g.owner, dmg, g.kind, cp, dir * knock);
  }
  // grenades and tower charges blow up player-built blocks nearby (terrain and spawn pillars are safe);
  // what is left without support collapses
  if (charge) BlastBlocks(g.pos, kChargeRadius, true);
  else if (!shock) BlastBlocks(g.pos, kGrenadeBlockRadius, false);
}

}  // namespace bf

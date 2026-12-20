// Physics identity update (2026-12): reaction states, the physics items (gust, bubble, gravity gun, tower charge,
// slime, airbag, gravity orb) and the block side (durability, support check, falling structures).
// Everything here is server authority; clients get the results through snapshots (en, ct, gb), events and block
// messages.
#include <algorithm>
#include <cmath>
#include "../../../shared/structure.h"
#include "game_server.h"

namespace bf {

namespace {
long long CellKey(const CellPos& c) {
  return ((long long)(c.x + 1000) * 4000000LL) + (long long)(c.y + 1000) * 2000LL + (c.z + 1000);
}

bool BoxHit(const V3& amn, const V3& amx, const V3& bmn, const V3& bmx) {
  return amn.x < bmx.x && amx.x > bmn.x && amn.y < bmx.y && amx.y > bmn.y && amn.z < bmx.z && amx.z > bmn.z;
}
const int kN6[6][3] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};
}  // namespace

// ---------------------------------------------------------------- movement modifiers / reaction states

MoveMods GameServer::ModsFor(const ServerPlayer& p, bool frozen) const {
  MoveMods m;
  if (p.buffs[BuffSpeed] > 0) m.speed = kSpeedBuff;
  if (p.buffs[BuffJump] > 0) m.jump = kJumpBuff;
  if (p.buffs[BuffFeather] > 0) m.maxFall = kFeatherFall;
  m.frozen = frozen;
  m.noControl = p.ctl == proto::CtlStagger || p.ctl == proto::CtlRagdoll;
  if (p.ctl == proto::CtlRagdoll) m.bounce = kRagdollBounce;
  m.pogo = p.HeldItem() == ItemPogo;
  if (OnSlime(p.move.pos)) m.traction = kSlimeTraction;
  return m;
}

void GameServer::UpdateCtl(ServerPlayer& p) {
  p.ctlTime += kTickDt;
  if (p.ctl == proto::CtlStagger && p.ctlTime >= kStaggerTime) {
    p.ctl = proto::CtlNormal;
  } else if (p.ctl == proto::CtlRagdoll) {
    float hs = std::sqrt(p.move.vel.x * p.move.vel.x + p.move.vel.z * p.move.vel.z);
    if ((p.ctlTime >= kRagdollMinTime && p.move.onGround && hs < 3.0f) || p.ctlTime >= kRagdollMaxTime) {
      p.ctl = proto::CtlNormal;
    }
  }
}

bool GameServer::OnSlime(const V3& feet) const {
  for (const auto& s : slime_) {
    float dx = feet.x - s.pos.x, dz = feet.z - s.pos.z;
    if (dx * dx + dz * dz < kSlimeRadius * kSlimeRadius && std::fabs(feet.y - s.pos.y) < 1.2f) return true;
  }
  return false;
}

void GameServer::AddSlime(const V3& point) {
  // settle on the top of the block column under the point
  int x = int(std::floor(point.x)), z = int(std::floor(point.z));
  int y = int(std::floor(point.y + 0.3f));
  for (int k = 0; k < 6 && y > 0 && !world_.Solid(x, y - 1, z); ++k) --y;
  if (slime_.size() >= 16) slime_.erase(slime_.begin());
  SlimePatch s;
  s.id = nextObjId_++;
  s.pos = {point.x, float(y), point.z};
  s.left = kSlimeTime;
  slime_.push_back(s);
  proto::EventMsg e;
  e.kind = proto::EventKind::Slime;
  e.p = s.pos;
  Event(e);
}

// ---------------------------------------------------------------- items

void GameServer::UseGust(ServerPlayer& p, const V3& dir) {
  const V3 eye = Eye(p);
  const float cosCone = std::cos(kGustConeDeg * kPi / 180.0f);
  auto inCone = [&](const V3& at, float& f) {
    V3 d = at - eye;
    float dist = Len(d);
    if (dist > kGustRange || dist < 1e-3f) return false;
    if (Dot(d * (1.0f / dist), dir) < cosCone) return false;
    // blocked by a solid block in between?
    RayHit h = world_.Raycast(eye, d * (1.0f / dist), dist);
    if (h.hit && h.dist < dist - 0.6f) return false;
    f = 1.0f - 0.45f * (dist / kGustRange);
    return true;
  };
  V3 flat = Norm(V3{dir.x, 0, dir.z});
  for (auto& kv : players_) {
    ServerPlayer& t = kv.second;
    if (!t.joined || !t.alive || t.id == p.id) continue;
    float f;
    if (!inCone(t.move.pos + V3{0, 1.0f, 0}, f)) continue;
    V3 imp = flat * (kGustPush * f) + V3{0, kGustLift * f + std::max(0.0f, dir.y) * 6.0f, 0};
    if (t.ctl == proto::CtlBubble) {  // the bubble takes the wind: steer it
      for (auto& b : bubbles_)
        if (b.id == t.rideBubble) b.vel = b.vel + dir * (kGustPush * 0.6f * f);
      continue;
    }
    Push(t, p.id, imp);
  }
  for (auto& b : bubbles_) {
    float f;
    if (b.rider < 0 && inCone(b.pos, f)) b.vel = b.vel + dir * (kGustPush * 0.6f * f);
  }
  for (auto& g : projectiles_) {
    float f;
    if (!g.stuck && inCone(g.pos, f)) g.vel = g.vel + dir * (kGustPush * 0.8f * f);
  }
  // recoil: in the air (or bouncing on a pogo stick) the blast pushes you the other way
  if (!p.move.onGround || p.HeldItem() == ItemPogo) {
    p.move.vel = p.move.vel - dir * kGustRecoil;
    if (dir.y < -0.5f) p.fallStartY = p.move.pos.y;  // shooting down to brake a fall is a soft landing trick
    p.move.onGround = false;
  }
  proto::EventMsg e;
  e.kind = proto::EventKind::Gust;
  e.a = p.id;
  e.p = eye + dir * 0.6f;
  e.q = dir;
  Event(e);
}

void GameServer::UseBubble(ServerPlayer& p, const V3& dir) {
  // one bubble per player: blowing a new one pops the old one
  for (auto& b : bubbles_)
    if (b.owner == p.id) PopBubble(b);
  if (int(bubbles_.size()) >= kMaxBubbles) PopBubble(bubbles_.front());
  Bubble b;
  b.id = nextObjId_++;
  b.owner = p.id;
  // shot (nearly) straight up: the bubble starts just above your head and drifts slowly, so you can jump in
  const bool up = dir.y > 0.8f;
  b.pos = Eye(p) + dir * (up ? 0.9f : 2.2f);
  b.vel = dir * (up ? 1.0f : kBubbleSpeed);
  bubbles_.push_back(b);
  proto::EventMsg e;
  e.kind = proto::EventKind::Bubble;
  e.a = p.id;
  e.b = b.id;
  e.n = 0;
  e.p = b.pos;
  Event(e);
}

void GameServer::UseGravityGun(ServerPlayer& p, const V3& dir) {
  if (p.grabbed == 0) {
    // grab: a plain built block within reach (reinforced / anchor blocks and terrain are too heavy)
    RayHit h = world_.Raycast(Eye(p), dir, kGrabRange);
    if (!h.hit) return;
    uint8_t v = world_.Get(h.cell.x, h.cell.y, h.cell.z);
    if (v != CellBuilt) return;
    p.grabbed = v;
    RemoveBlocks({h.cell});
    proto::EventMsg e;
    e.kind = proto::EventKind::Grab;
    e.a = p.id;
    e.n = v;
    e.p = {h.cell.x + 0.5f, h.cell.y + 0.5f, h.cell.z + 0.5f};
    Event(e);
    p.useCd = kGravGunCooldown;
    return;
  }
  if (int(projectiles_.size()) >= kMaxProjectiles) return;
  Projectile g;
  g.id = nextProjectileId_++;
  g.kind = ItemGravityGun;
  g.owner = p.id;
  g.block = p.grabbed;
  g.pos = Eye(p) + dir * 1.3f;
  g.vel = dir * kLaunchSpeed;
  g.gravity = kLaunchGravity;
  projectiles_.push_back(g);
  proto::EventMsg e;
  e.kind = proto::EventKind::Launch;
  e.a = p.id;
  e.n = p.grabbed;
  e.p = g.pos;
  e.q = g.vel;
  Event(e);
  p.grabbed = 0;
  ConsumeHeld(p);
  p.useCd = kGravGunCooldown;
}

void GameServer::UseTowerCharge(ServerPlayer& p, const V3& dir) {
  RayHit h = world_.Raycast(Eye(p), dir, kBuildRange);
  if (!h.hit || int(projectiles_.size()) >= kMaxProjectiles) return;
  Projectile g;
  g.id = nextProjectileId_++;
  g.kind = ItemTowerCharge;
  g.owner = p.id;
  g.stuck = true;
  g.stuckCell = h.cell;
  g.pos = V3{h.cell.x + 0.5f, h.cell.y + 0.5f, h.cell.z + 0.5f} +
          V3{float(h.normal.x), float(h.normal.y), float(h.normal.z)} * 0.6f;
  projectiles_.push_back(g);
  ConsumeHeld(p);
  p.useCd = 0.5f;
  proto::EventMsg e;
  e.kind = proto::EventKind::Charge;
  e.a = p.id;
  e.n = 0;
  e.p = g.pos;
  Event(e);
}

// ---------------------------------------------------------------- world objects

void GameServer::PopBubble(Bubble& b) {
  if (b.age > kBubbleLife) return;
  b.age = kBubbleLife + 1;  // removed by SimulateBubbles
  if (ServerPlayer* r = Find(b.rider)) {
    if (r->ctl == proto::CtlBubble) r->ctl = proto::CtlNormal;
    r->rideBubble = -1;
    r->fallStartY = r->move.pos.y;
  }
  b.rider = -1;
  proto::EventMsg e;
  e.kind = proto::EventKind::Bubble;
  e.a = b.owner;
  e.b = b.id;
  e.n = 1;
  e.p = b.pos;
  Event(e);
}

void GameServer::SimulateBubbles() {
  for (auto& b : bubbles_) {
    if (b.age > kBubbleLife) continue;
    b.age += kTickDt;
    if (b.age > kBubbleLife) { b.age = kBubbleLife; PopBubble(b); continue; }  // time is up
    // drag toward a slow upward drift
    float k = std::min(1.0f, 1.6f * kTickDt);
    b.vel.x += (0 - b.vel.x) * k;
    b.vel.z += (0 - b.vel.z) * k;
    b.vel.y += (kBubbleRise - b.vel.y) * k;
    V3 np = b.pos + b.vel * kTickDt;
    const V3 r{0.6f, 0.6f, 0.6f};
    if (world_.BoxOverlapsSolid(np - r, np + r)) {  // bumping into blocks: slide / stop on that axis
      V3 t = b.pos;
      t.x = np.x; if (world_.BoxOverlapsSolid(t - r, t + r)) { t.x = b.pos.x; b.vel.x = 0; }
      t.y = np.y; if (world_.BoxOverlapsSolid(t - r, t + r)) { t.y = b.pos.y; b.vel.y = 0; }
      t.z = np.z; if (world_.BoxOverlapsSolid(t - r, t + r)) { t.z = b.pos.z; b.vel.z = 0; }
      np = t;
    }
    b.pos = np;
    if (b.pos.y > kWorldMinY + kWorldSizeY + 6) { PopBubble(b); continue; }
    if (gasActive_ && b.pos.y < gasLevel_ - 0.5f) b.vel.y = std::max(b.vel.y, 3.0f);  // floats out of the gas

    if (b.rider < 0) {
      // someone in the air touching the bubble climbs in
      for (auto& kv : players_) {
        ServerPlayer& t = kv.second;
        if (!t.joined || !t.alive || t.ctl == proto::CtlBubble || t.move.onGround) continue;
        if (t.ctl == proto::CtlRagdoll && t.ctlTime < 0.3f) continue;
        V3 c = t.move.pos + V3{0, 0.9f, 0};
        if (Len(c - b.pos) < kBubbleRadius + 0.35f) {
          b.rider = t.id;
          b.rideTime = 0;
          t.ctl = proto::CtlBubble;
          t.ctlTime = 0;
          t.rideBubble = b.id;
          b.vel = b.vel + t.move.vel * 0.3f;
          proto::EventMsg e;
          e.kind = proto::EventKind::Bubble;
          e.a = b.owner;
          e.b = b.id;
          e.n = 2;
          e.w = t.id;
          e.p = b.pos;
          Event(e);
          break;
        }
      }
    } else {
      b.rideTime += kTickDt;
      ServerPlayer* t = Find(b.rider);
      if (!t || !t->alive || t->ctl != proto::CtlBubble) { b.rider = -1; continue; }
      t->move.pos = b.pos - V3{0, 0.9f, 0};
      t->move.vel = b.vel;
      t->move.onGround = false;
      t->fallStartY = t->move.pos.y;
    }
  }
  bubbles_.erase(std::remove_if(bubbles_.begin(), bubbles_.end(), [](const Bubble& b) { return b.age > kBubbleLife; }),
                 bubbles_.end());
}

void GameServer::SimulateFields() {
  for (auto& s : slime_) s.left -= kTickDt;
  slime_.erase(std::remove_if(slime_.begin(), slime_.end(), [](const SlimePatch& s) { return s.left <= 0; }),
               slime_.end());
  for (auto& f : fields_) {
    f.left -= kTickDt;
    auto pull = [&](const V3& at, V3& vel, float scale) {
      V3 d = f.pos - at;
      float dist = Len(d);
      if (dist > kOrbRadius || dist < 0.4f) return false;
      float a = kOrbPull * (1.0f + (1.0f - dist / kOrbRadius)) * scale;
      vel = vel + d * (a * kTickDt / dist);
      return true;
    };
    for (auto& kv : players_) {
      ServerPlayer& t = kv.second;
      if (!t.joined || !t.alive) continue;
      if (t.ctl == proto::CtlBubble) {
        for (auto& b : bubbles_) if (b.id == t.rideBubble) pull(b.pos, b.vel, 0.7f);
        continue;
      }
      V3 v = t.move.vel;
      if (pull(t.move.pos + V3{0, 0.9f, 0}, v, 1.0f)) {
        t.move.vel = v;
        if (v.y > 0.5f) t.move.onGround = false;
        if (f.owner >= 0 && f.owner != t.id) { t.lastAttacker = f.owner; t.lastAttackerAge = 0; }
      }
    }
    for (auto& b : bubbles_) if (b.rider < 0) pull(b.pos, b.vel, 0.7f);
    for (auto& g : projectiles_) {
      if (g.stuck) continue;
      if (pull(g.pos, g.vel, g.kind == ItemGravityGun ? 1.6f : 1.0f)) {
        // debris circles the center instead of flying straight through it
        float sp = Len(g.vel);
        if (sp > 16.0f) g.vel = g.vel * (16.0f / sp);
        if (g.kind == ItemGravityGun) g.age = std::min(g.age, 2.0f);
      }
    }
  }
  fields_.erase(std::remove_if(fields_.begin(), fields_.end(), [](const GravField& f) { return f.left <= 0; }),
                fields_.end());
}

void GameServer::CheckAirbag(ServerPlayer& p) {
  if (p.airbagUsed || p.move.onGround || p.move.vel.y > -kAirbagFallSpeed || p.ctl == proto::CtlBubble) return;
  if (p.HeldItem() == ItemPogo || p.buffs[BuffFeather] > 0) return;
  int slot = -1;
  for (int i = 0; i < kInvSlots; ++i)
    if (p.inv[i].item == ItemAirbag && p.inv[i].count > 0) slot = i;
  if (slot < 0) return;
  // would this fall kill you? ground below (if any), the gas, or the void
  const int x = int(std::floor(p.move.pos.x)), z = int(std::floor(p.move.pos.z));
  int ground = -1000;
  for (int y = int(std::floor(p.move.pos.y)); y >= 0; --y)
    if (world_.Solid(x, y, z)) { ground = y + 1; break; }
  const float fell = p.fallStartY - p.move.pos.y;
  bool deadly = false;
  bool cushionOnGround = false;
  if (ground < -999) deadly = fell > 4.0f;  // nothing below: the void
  else if (gasActive_ && p.move.pos.y < gasLevel_ + 1.5f && fell > 3.0f) deadly = true;
  else {
    float total = p.fallStartY - ground;
    float dmg = (total - kSafeFall) * kFallDamagePerBlock;
    if (total > kAirbagDropBlocks && dmg >= p.hp * 0.8f && p.move.pos.y - ground < 4.0f) { deadly = true; cushionOnGround = true; }
  }
  if (!deadly) return;
  p.inv[slot] = InvSlot{};
  p.airbagUsed = true;
  ++p.stat[StatAirbag];
  p.move.vel.y = kAirbagBounce;
  p.move.vel.x *= 0.5f;
  p.move.vel.z *= 0.5f;
  p.fallStartY = p.move.pos.y;
  if (p.ctl == proto::CtlRagdoll) p.ctl = proto::CtlNormal;
  // a 3x3 cushion: on the ground under you, or right under your feet over the void / gas
  int cy = cushionOnGround ? ground : int(std::floor(p.move.pos.y)) - 1;
  AirbagCushion c;
  c.left = kAirbagLife;
  std::vector<CellChange> list;
  for (int dz = -1; dz <= 1; ++dz)
    for (int dx = -1; dx <= 1; ++dx)
      if (world_.Get(x + dx, cy, z + dz) == CellAir && world_.InBounds(x + dx, cy, z + dz)) {
        world_.Set(x + dx, cy, z + dz, CellAirbag);
        c.cells.push_back({x + dx, cy, z + dz});
        list.push_back({{x + dx, cy, z + dz}, CellAirbag});
      }
  if (!list.empty()) { SendBlocks(list); cushions_.push_back(c); }
  proto::EventMsg e;
  e.kind = proto::EventKind::Airbag;
  e.a = p.id;
  e.p = p.move.pos;
  Event(e);
}

void GameServer::SimulateCushions() {
  for (auto& c : cushions_) {
    c.left -= kTickDt;
    if (c.left > 0) continue;
    std::vector<CellChange> list;
    for (const auto& cell : c.cells)
      if (world_.Get(cell.x, cell.y, cell.z) == CellAirbag) {
        world_.Set(cell.x, cell.y, cell.z, CellAir);
        list.push_back({cell, CellAir});
      }
    if (!list.empty()) SendBlocks(list);
  }
  cushions_.erase(std::remove_if(cushions_.begin(), cushions_.end(), [](const AirbagCushion& c) { return c.left <= 0; }),
                  cushions_.end());
}

// ---------------------------------------------------------------- blocks: durability, support, collapse

void GameServer::SendBlocks(const std::vector<CellChange>& list) {
  if (list.empty()) return;
  if (list.size() == 1) {  // a single change keeps the plain "blk" message
    proto::BlockChange bc;
    bc.cell = list[0].cell;
    bc.value = list[0].value;
    net_.broadcast(proto::Encode(bc));
    return;
  }
  proto::BlockBatch b;
  b.list = list;
  net_.broadcast(proto::Encode(b));
}

bool GameServer::HitBlock(const CellPos& c, int hits) {
  uint8_t v = world_.Get(c.x, c.y, c.z);
  if (v == CellBuilt) return true;
  if (v != CellReinforced && v != CellAnchor) return false;
  int& h = blockHits_[CellKey(c)];
  h += hits;
  if (h >= kReinforcedHits) { blockHits_.erase(CellKey(c)); return true; }
  return false;
}

void GameServer::RemoveBlocks(const std::vector<CellPos>& cells) {
  std::vector<CellChange> list;
  for (const auto& c : cells) {
    uint8_t v = world_.Get(c.x, c.y, c.z);
    if (v == CellAir) continue;
    if (IsBuiltBlock(v)) world_.AdjustBuiltCount(-1);
    world_.Set(c.x, c.y, c.z, CellAir);
    blockHits_.erase(CellKey(c));
    list.push_back({c, CellAir});
  }
  SendBlocks(list);
  SupportCheck(cells);
}

void GameServer::BlastBlocks(const V3& center, float radius, bool strong) {
  const int r = int(std::ceil(radius));
  const int cx = int(std::floor(center.x)), cy = int(std::floor(center.y)), cz = int(std::floor(center.z));
  std::vector<CellPos> gone;
  for (int y = cy - r; y <= cy + r; ++y)
    for (int z = cz - r; z <= cz + r; ++z)
      for (int x = cx - r; x <= cx + r; ++x) {
        uint8_t v = world_.Get(x, y, z);
        if (!IsBuiltBlock(v)) continue;  // terrain, spawn pillars and bedrock are never blown up
        float d = Len(V3{x + 0.5f, y + 0.5f, z + 0.5f} - center);
        if (d > radius) continue;
        if (v == CellBuilt || HitBlock({x, y, z}, (strong && d < radius * 0.45f) ? kReinforcedHits : 1))
          gone.push_back({x, y, z});
      }
  if (!gone.empty()) RemoveBlocks(gone);
}

void GameServer::SupportCheck(const std::vector<CellPos>& changed) {
  if (changed.empty()) return;
  std::vector<LooseGroup> groups = FindLooseGroups(world_, changed);
  for (auto& g : groups) {
    if (g.cells.empty()) continue;
    // already held / falling? (a cell of an anchored group that is still in the world)
    bool held = false;
    for (const auto& f : falling_)
      if (f.hold > 0)
        for (const auto& c : f.cells)
          if (c.cell == g.cells[0].cell) held = true;
    if (held) continue;
    FallingChunk f;
    f.id = nextObjId_++;
    f.cells = std::move(g.cells);
    f.anchors = g.anchors;
    if (g.anchors > 0 && int(f.cells.size()) <= g.anchors * kAnchorHoldMax) {
      f.hold = kAnchorHoldTime;  // the anchor holds it up for a while (cells stay in the world)
      falling_.push_back(std::move(f));
      continue;
    }
    if (int(falling_.size()) >= kMaxFalling || int(f.cells.size()) > kMaxFallingCells) {
      // too much at once: it crumbles to dust
      std::vector<CellChange> list;
      for (const auto& c : f.cells) {
        world_.Set(c.cell.x, c.cell.y, c.cell.z, CellAir);
        world_.AdjustBuiltCount(-1);
        list.push_back({c.cell, CellAir});
      }
      SendBlocks(list);
      continue;
    }
    for (const auto& c : f.cells) {
      world_.Set(c.cell.x, c.cell.y, c.cell.z, CellAir);
      world_.AdjustBuiltCount(-1);
      blockHits_.erase(CellKey(c.cell));
    }
    proto::FallStart fs;
    fs.id = f.id;
    fs.cells = f.cells;
    net_.broadcast(proto::Encode(fs));
    falling_.push_back(std::move(f));
  }
}

void GameServer::SimulateFalling() {
  for (size_t i = 0; i < falling_.size();) {
    FallingChunk& f = falling_[i];
    if (f.hold > 0) {
      f.hold -= kTickDt;
      if (f.hold > 0) { ++i; continue; }
      // the anchor gives up: still without support? then it falls now
      bool support = false;
      for (const auto& c : f.cells) {
        if (world_.Get(c.cell.x, c.cell.y, c.cell.z) == CellAir) continue;
        for (auto& d : kN6) {
          uint8_t v = world_.Get(c.cell.x + d[0], c.cell.y + d[1], c.cell.z + d[2]);
          if (IsSolid(v) && !IsBuiltBlock(v)) support = true;
        }
      }
      std::vector<CellPos> cells;
      for (const auto& c : f.cells) cells.push_back(c.cell);
      falling_.erase(falling_.begin() + long(i));
      if (!support) {
        // run the normal check on the group itself; anchors do not hold a second time
        std::vector<LooseGroup> groups = FindLooseGroups(world_, cells);
        if (groups.empty() && cells.size() == 1 && IsBuiltBlock(world_.Get(cells[0].x, cells[0].y, cells[0].z))) {
          LooseGroup lg;
          lg.cells.push_back({cells[0], world_.Get(cells[0].x, cells[0].y, cells[0].z)});
          groups.push_back(lg);
        }
        for (auto& g : groups) {
          if (int(falling_.size()) >= kMaxFalling) break;
          FallingChunk nf;
          nf.id = nextObjId_++;
          nf.cells = std::move(g.cells);
          for (const auto& c : nf.cells) {
            world_.Set(c.cell.x, c.cell.y, c.cell.z, CellAir);
            world_.AdjustBuiltCount(-1);
          }
          proto::FallStart fs;
          fs.id = nf.id;
          fs.cells = nf.cells;
          net_.broadcast(proto::Encode(fs));
          falling_.push_back(std::move(nf));
        }
      }
      continue;
    }

    f.vy = std::max(f.vy - kGravity * kTickDt, -kMaxFallSpeed);
    const float newOff = f.off + f.vy * kTickDt;
    // landing test at the integer offset just below the new position
    const int d = int(std::floor(newOff));
    bool land = false;
    for (const auto& c : f.cells) {
      int y = c.cell.y + d;
      if (y < 0 || world_.Solid(c.cell.x, y, c.cell.z)) { land = true; break; }
    }
    // crush players in the way (once per structure)
    for (auto& kv : players_) {
      ServerPlayer& t = kv.second;
      if (!t.joined || !t.alive || f.vy > -3.0f) continue;
      if (std::find(f.hit.begin(), f.hit.end(), t.id) != f.hit.end()) continue;
      V3 mn = PlayerBoxMin(t.move.pos), mx = PlayerBoxMax(t.move.pos);
      for (const auto& c : f.cells) {
        V3 bmn{float(c.cell.x), c.cell.y + newOff, float(c.cell.z)};
        if (BoxHit(bmn, bmn + V3{1, 1, 1}, mn, mx)) {
          f.hit.push_back(t.id);
          V3 away = t.move.pos - V3{c.cell.x + 0.5f, t.move.pos.y, c.cell.z + 0.5f};
          away = Len(away) > 0.05f ? Norm(away) : V3{1, 0, 0};
          int dmg = int(std::lround(kFallDamage * std::min(1.0f, -f.vy / 20.0f)));
          Damage(t, -1, std::max(5, dmg), proto::kCauseFall, t.move.pos + V3{0, 1.6f, 0}, away * 10.0f + V3{0, 4, 0});
          break;
        }
      }
    }
    if (!land && newOff > -80.0f) { f.off = newOff; ++i; continue; }

    // landed (or lost in the void): place the blocks at their resting place; hard landings break plain blocks
    const int rest = land ? d + 1 : -1000;
    std::vector<CellChange> list;
    V3 sum{0, 0, 0};
    std::uniform_real_distribution<float> u(0, 1);
    const bool hard = -f.off > 5.0f;
    for (const auto& c : f.cells) {
      if (rest < -999) continue;
      CellPos to{c.cell.x, c.cell.y + rest, c.cell.z};
      sum = sum + V3{to.x + 0.5f, to.y + 0.5f, to.z + 0.5f};
      if (world_.Get(to.x, to.y, to.z) != CellAir || !world_.InBounds(to.x, to.y, to.z)) continue;
      if (hard && c.value == CellBuilt && u(rng_) < 0.35f) continue;
      bool inPlayer = false;
      V3 bmn{float(to.x), float(to.y), float(to.z)};
      for (auto& kv : players_)
        if (kv.second.joined && kv.second.alive &&
            BoxHit(bmn, bmn + V3{1, 1, 1}, PlayerBoxMin(kv.second.move.pos), PlayerBoxMax(kv.second.move.pos)))
          inPlayer = true;
      if (inPlayer || world_.BuiltCount() >= kMaxBuiltBlocks) continue;
      world_.Set(to.x, to.y, to.z, c.value);
      world_.AdjustBuiltCount(1);
      list.push_back({to, c.value});
    }
    proto::EventMsg e;
    e.kind = proto::EventKind::FallLand;
    e.a = f.id;
    e.n = int(list.size());
    e.p = f.cells.empty() ? V3{0, 0, 0} : sum * (1.0f / float(f.cells.size()));
    Event(e);  // first the event (clients drop the moving piece), then the cells
    SendBlocks(list);
    falling_.erase(falling_.begin() + long(i));
  }
}

void GameServer::ClearPhysicsObjects() {
  bubbles_.clear();
  slime_.clear();
  fields_.clear();
  falling_.clear();
  cushions_.clear();
  drops_.clear();
  blockHits_.clear();
  for (auto& kv : players_) {
    kv.second.ctl = proto::CtlNormal;
    kv.second.rideBubble = -1;
    kv.second.grabbed = 0;
    kv.second.airbagUsed = false;
    kv.second.survivedGas = false;
  }
}

}  // namespace bf

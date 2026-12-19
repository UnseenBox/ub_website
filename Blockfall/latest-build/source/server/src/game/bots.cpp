// Server-side bots: they fill rooms so a player alone still gets a full round.
// A bot is an ordinary ServerPlayer whose inputs and item uses come from this file instead of a socket.
// Behaviour (decided ~10 times per second, movement every tick):
//   heal when hurt, drink buff potions, fight the nearest visible enemy with the best item for the distance,
//   get down from a pillar (feather, warp orb, or a staircase of blocks toward the center), open loot crates
//   with the shovel, dig the ground for blocks, and tower up above the toxic gas once it is released.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include "game_server.h"

namespace bf {

namespace {

const char* const kBotNames[] = {
    "PixelPete",  "BlockyBella", "ZigZag",     "CubeKid",    "Sky_Hopper", "Brickster",  "Nova.Bot",
    "MossyMax",   "Tumbleweed",  "Quartz",     "Echo_7",     "Ziggy",      "LuckyLou",   "Crumble",
    "Pebbles",    "Boomer_Bot",  "Skyler",     "Dash",       "Marbles",    "Juniper",    "Rocco",
    "Willow.B",   "Fuzzy",       "Captain_Ka", "Breezy",     "Domino",     "Sprocket",   "Mango",
};
constexpr int kBotNameCount = int(sizeof(kBotNames) / sizeof(kBotNames[0]));

float Rand(std::mt19937& rng, float a, float b) { return std::uniform_real_distribution<float>(a, b)(rng); }

// Yaw / pitch that look along d (see DirFromYawPitch).
float YawOf(const V3& d) { return std::atan2(-d.x, -d.z); }
float PitchOf(const V3& d) { return std::atan2(d.y, std::sqrt(d.x * d.x + d.z * d.z)); }

// Pitch to throw a projectile (speed, extra upward speed, gravity) from `from` so it lands on `to`.
float SolvePitch(const V3& from, const V3& to, float speed, float up, float g) {
  float dx = to.x - from.x, dz = to.z - from.z;
  float D = std::sqrt(dx * dx + dz * dz), H = to.y - from.y;
  float best = PitchOf(to - from), bestErr = 1e9f;
  for (float p = -1.2f; p <= 1.2f; p += 0.02f) {
    float vx = speed * std::cos(p), vy = speed * std::sin(p) + up;
    if (vx < 0.5f) continue;
    float t = D / vx;
    float err = std::fabs(vy * t - 0.5f * g * t * t - H);
    if (err < bestErr - 0.01f) { bestErr = err; best = p; }
  }
  return best;
}

struct RangedPref { int item; float minD, maxD, speed, up, gravity; };
// Ranged items in order of preference. speed 0 = hitscan (pistol).
constexpr RangedPref kRanged[] = {
    {ItemGustCannon, 0.0f, 9.0f, 0.0f, 0.0f, 0.0f},           // aimed straight (speed 0 = no arc)
    {ItemPistol, 0.0f, 40.0f, 0.0f, 0.0f, 0.0f},
    {ItemBow, 0.0f, 38.0f, kArrowSpeed, 0.5f, kArrowGravity},
    {ItemShockBomb, 3.0f, 17.0f, kShockThrowSpeed, 3.0f, kGrenadeGravity},
    {ItemSnowball, 0.0f, 24.0f, kSnowballSpeed, 3.0f, kSnowballGravity},
    {ItemGrenade, 5.0f, 16.0f, kGrenadeThrowSpeed, 3.0f, kGrenadeGravity},
    {ItemGravityOrb, 4.0f, 18.0f, kOrbSpeed, 3.0f, kGrenadeGravity},
    {ItemSlimeBall, 3.0f, 20.0f, kSlimeSpeed, 3.0f, kSlimeGravity},
};

}  // namespace

// ------------------------------------------------------------------ roster
void GameServer::AddBot() {
  int id = nextId_++;
  ServerPlayer p;
  p.id = id;
  p.bot = true;
  p.brain.skill = Rand(rng_, 0.55f, 0.95f);
  p.brain.think = Rand(rng_, 0.0f, 0.3f);
  p.brain.builder = Rand(rng_, 0.0f, 1.0f) < 0.45f;
  players_[id] = p;
  // a name nobody in the room uses yet
  std::string name;
  for (int tries = 0; tries < 40 && name.empty(); ++tries) {
    std::string cand = kBotNames[std::uniform_int_distribution<int>(0, kBotNameCount - 1)(rng_)];
    bool used = false;
    for (const auto& kv : players_) used = used || (kv.second.joined && kv.second.name == cand);
    if (!used) name = cand;
  }
  if (name.empty()) name = "Bot" + std::to_string(id);
  Join(players_[id], name, RandomLook(rng_), true);
}

void GameServer::RemoveBot() {
  int pick = -1;
  for (const auto& kv : players_)  // prefer a bot that is out of the round anyway
    if (kv.second.joined && kv.second.bot && (pick < 0 || !kv.second.alive)) pick = kv.first;
  if (pick >= 0) OnDisconnect(pick);
}

bool GameServer::MakeRoomForHuman() {
  if (PlayerCount() < kMaxPlayers) return true;
  if (BotCount() == 0) return false;
  RemoveBot();
  return true;
}

void GameServer::BalanceBots() {
  if (training_) return;  // the training room keeps its dummy
  int want = botFill_ ? std::max(0, botTarget_ - HumanCount()) : 0;
  if (HumanCount() == 0) want = 0;  // nobody to play with: the lobby closes the room
  while (BotCount() > want) RemoveBot();
  while (BotCount() < want && PlayerCount() < kMaxPlayers) AddBot();
}

// ------------------------------------------------------------------ helpers
int GameServer::BotFindItem(const ServerPlayer& b, int item) const {
  for (int i = 0; i < kInvSlots; ++i)
    if (b.inv[i].count > 0 && b.inv[i].item == item) return i;
  if (item == ItemNone)
    for (int i = 0; i < kInvSlots; ++i)
      if (b.inv[i].count <= 0) return i;
  return -1;
}

bool GameServer::BotUseSlotItem(ServerPlayer& b, int item, float yaw, float pitch) {
  int slot = BotFindItem(b, item);
  if (slot < 0 || b.useCd > 0) return false;
  b.held = slot;
  b.brain.yaw = yaw;
  b.brain.pitch = pitch;
  proto::Use u;
  u.slot = slot;
  u.yaw = yaw;
  u.pitch = pitch;
  HandleUse(b, u);
  return true;
}

// Place (blocks) or remove (shovel for terrain/crates, any item for built blocks). True if the cell changed.
bool GameServer::BotBuild(ServerPlayer& b, bool place, const CellPos& c, int item) {
  int slot = BotFindItem(b, item);
  if (slot < 0 || (place ? b.buildCd > 0 : b.digCd > 0)) return false;
  b.held = slot;
  V3 to = V3{c.x + 0.5f, c.y + 0.5f, c.z + 0.5f} - Eye(b);
  b.brain.yaw = YawOf(to);
  b.brain.pitch = PitchOf(to);
  uint8_t before = world_.Get(c.x, c.y, c.z);
  proto::Build m;
  m.place = place;
  m.cell = c;
  HandleBuild(b, m);
  return world_.Get(c.x, c.y, c.z) != before;
}

namespace {
CellPos StandCell(const ServerPlayer& b) {
  return {int(std::floor(b.move.pos.x)), int(std::floor(b.move.pos.y + 0.01f)) - 1, int(std::floor(b.move.pos.z))};
}
int CountItem(const ServerPlayer& b, int item) {
  int n = 0;
  for (const auto& s : b.inv)
    if (s.count > 0 && s.item == item) n += s.count;
  return n;
}
void SnapToCell(ServerPlayer& b, const CellPos& c) {
  b.move.pos.x = c.x + 0.5f;
  b.move.pos.z = c.z + 0.5f;
  b.move.vel.x = b.move.vel.z = 0;
}
}  // namespace

// Walk toward goal (horizontal). Returns false once within stopDist. Avoids drops of more than ~3 blocks unless
// allowDrop; jumps over 1-block steps and digs through walls when stuck.
bool GameServer::BotGoTo(ServerPlayer& b, const V3& goal, float stopDist) {
  BotBrain& br = b.brain;
  V3 to = goal - b.move.pos;
  to.y = 0;
  float dist = Len(to);
  if (dist < stopDist) return false;
  const bool feather = b.buffs[BuffFeather] > 0;
  auto safe = [&](const V3& dir) {
    if (feather) return true;
    V3 n = b.move.pos + dir * 0.8f;
    int cx = int(std::floor(n.x)), cz = int(std::floor(n.z)), fy = int(std::floor(b.move.pos.y + 0.01f));
    for (int y = fy; y >= fy - 4; --y)
      if (world_.Solid(cx, y, cz)) return true;
    return false;
  };
  V3 dir = br.wander > 0 ? ForwardFlat(br.wanderYaw) : Norm(to);
  if (!safe(dir)) {
    bool found = false;
    for (float a : {0.6f, -0.6f, 1.3f, -1.3f}) {
      float yaw = YawOf(dir) + a;
      V3 d = ForwardFlat(yaw);
      if (safe(d)) { dir = d; found = true; break; }
    }
    if (!found) return true;  // cliff all around: stay
  }
  br.yaw = YawOf(dir);
  br.moveF = 1;
  br.sprint = dist > 6;
  if (br.stuck > 0.2f) {
    // blocked: jump a 1-block step, dig a wall
    V3 f = b.move.pos + dir * 0.8f;
    int cx = int(std::floor(f.x)), cz = int(std::floor(f.z)), fy = int(std::floor(b.move.pos.y + 0.01f));
    bool low = world_.Solid(cx, fy, cz), mid = world_.Solid(cx, fy + 1, cz);
    if (low && !mid && !world_.Solid(cx, fy + 2, cz)) br.jump = true;
    else if (br.stuck > 0.6f) {
      for (int y : {fy + 1, fy})
        if (world_.Solid(cx, y, cz) && IsMineable(world_.Get(cx, y, cz))) {
          BotBuild(b, false, {cx, y, cz}, ItemShovel);
          break;
        }
    }
    if (br.stuck > 3.0f) {
      br.wander = 1.2f;
      br.wanderYaw = Rand(rng_, -kPi, kPi);
      br.stuck = 0;
    }
  }
  return true;
}

// Climb: jump and place a block under the feet at the top of the jump (BotTick places it).
bool GameServer::BotTower(ServerPlayer& b, float needFeet) {
  if (b.move.pos.y >= needFeet) return false;
  if (CountItem(b, ItemBlocks) < 1) return false;
  if (!b.move.onGround) return true;
  CellPos sc = StandCell(b);
  if (!world_.Solid(sc.x, sc.y, sc.z)) return true;  // not centered on a block yet
  // headroom for the jump: dig leaves / dirt above, give up under a pillar top
  for (int y : {sc.y + 3, sc.y + 2}) {
    uint8_t c = world_.Get(sc.x, y, sc.z);
    if (c == CellAir) continue;
    if (!IsMineable(c)) return false;
    BotBuild(b, false, {sc.x, y, sc.z}, ItemShovel);
    return true;
  }
  SnapToCell(b, sc);
  b.brain.towerTop = sc.y;
  b.brain.jump = true;
  b.brain.pitch = -1.2f;
  return true;
}

// Dig the terrain next to the bot for blocks (each dug cell = +1 block).
bool GameServer::BotDigForBlocks(ServerPlayer& b) {
  if (CountItem(b, ItemBlocks) >= 40 || !b.move.onGround) return false;
  CellPos sc = StandCell(b);
  const int d4[4][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
  for (int dy : {1, 0, -1})
    for (const auto& d : d4) {
      CellPos c{sc.x + d[0], sc.y + dy, sc.z + d[1]};
      uint8_t v = world_.Get(c.x, c.y, c.z);
      if (v == CellAir || !IsMineable(v) || v == CellCrate) continue;
      if (b.digCd > 0) return true;
      BotBuild(b, false, c, ItemShovel);
      return true;
    }
  return false;
}

// A safe spot where the bot stands: up high, widen the 1x1 top into a platform (harder to knock off);
// on the ground, a waist-high cover wall around the bot. True while building (one block per decision).
bool GameServer::BotFortify(ServerPlayer& b, bool high) {
  BotBrain& br = b.brain;
  if (!b.move.onGround) return false;
  if (CountItem(b, ItemBlocks) < 1) return false;
  CellPos sc = StandCell(b);
  if (!world_.Solid(sc.x, sc.y, sc.z)) return false;
  if (!(sc == br.fortCell) || br.fortRound != roundNo_) {
    br.fortCell = sc;
    br.fortRound = roundNo_;
    br.fortPlaced = 0;
  }
  if (br.fortPlaced >= (high ? 8 : 4)) return false;  // done here
  if (br.actionCd > 0 || b.buildCd > 0) return true;
  static const int kRing[8][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {1, 1}, {-1, -1}, {1, -1}, {-1, 1}};
  const int dy = high ? 0 : 1;
  for (int i = 0; i < (high ? 8 : 4); ++i) {
    CellPos c{sc.x + kRing[i][0], sc.y + dy, sc.z + kRing[i][1]};
    if (world_.Solid(c.x, c.y, c.z)) continue;
    if (!high && world_.Solid(c.x, c.y + 1, c.z)) continue;
    V3 to = V3{c.x + 0.5f, c.y + 0.5f, c.z + 0.5f} - Eye(b);
    br.yaw = YawOf(to);
    br.pitch = PitchOf(to);
    if (BotBuild(b, true, c, ItemBlocks)) {
      ++br.fortPlaced;
      br.actionCd = Rand(rng_, 0.15f, 0.35f);
      return true;
    }
  }
  br.fortPlaced = 99;  // nothing left to place here
  return false;
}

// Nothing to do: look toward the nearest opponent (or sweep the arena) and hop now and then, never frozen.
void GameServer::BotLookAround(ServerPlayer& b) {
  BotBrain& br = b.brain;
  const V3 eye = Eye(b);
  const ServerPlayer* near = nullptr;
  float bestD = 1e9f;
  for (const auto& kv : players_) {
    const ServerPlayer& o = kv.second;
    if (o.id == b.id || !o.joined || !o.alive || !o.inRound) continue;
    float d = Len(o.move.pos - b.move.pos);
    if (d < bestD) { bestD = d; near = &o; }
  }
  br.lookSweep += 0.1f;
  if (near) {
    V3 to = near->move.pos + V3{0, 1.2f, 0} - eye;
    br.yaw = YawOf(to) + 0.35f * std::sin(br.lookSweep * 0.7f);
    br.pitch = PitchOf(to);
  } else {
    br.yaw += 0.12f;
    br.pitch = -0.2f;
  }
  if (b.move.onGround && br.hop <= 0) {
    br.hop = Rand(rng_, 1.5f, 4.0f);
    br.jump = true;
  }
}

// Get down from a pillar or tower: a staircase toward the arena center. Each step: place a helper block next
// to the one we stand on, the step block under the helper, remove the helper, walk down one block.
bool GameServer::BotDescend(ServerPlayer& b) {
  BotBrain& br = b.brain;
  if (br.stairStage == 3) return true;  // walking down (BotTick)
  if (!b.move.onGround) return true;
  if (CountItem(b, ItemBlocks) < 2 && br.stairStage < 2) return false;
  if (br.actionCd > 0) return true;
  CellPos sc = StandCell(b);
  if (!world_.Solid(sc.x, sc.y, sc.z)) return true;
  if (br.stairStage == 0) {
    SnapToCell(b, sc);
    float cx = -(sc.x + 0.5f), cz = -(sc.z + 0.5f);
    int axes[2][2];
    if (std::fabs(cx) >= std::fabs(cz)) {
      axes[0][0] = cx > 0 ? 1 : -1; axes[0][1] = 0;
      axes[1][0] = 0; axes[1][1] = cz > 0 ? 1 : -1;
    } else {
      axes[0][0] = 0; axes[0][1] = cz > 0 ? 1 : -1;
      axes[1][0] = cx > 0 ? 1 : -1; axes[1][1] = 0;
    }
    int pick = -1;
    for (int i = 0; i < 2 && pick < 0; ++i) {
      int nx = sc.x + axes[i][0], nz = sc.z + axes[i][1];
      bool clear = true;
      for (int y = sc.y; y <= sc.y + 2; ++y) clear = clear && !world_.Solid(nx, y, nz);
      if (clear) pick = i;
    }
    if (pick < 0) {  // both ways blocked (trees): dig the first way open
      int nx = sc.x + axes[0][0], nz = sc.z + axes[0][1];
      for (int y = sc.y + 2; y >= sc.y; --y)
        if (world_.Solid(nx, y, nz)) {
          if (!IsMineable(world_.Get(nx, y, nz))) return false;
          BotBuild(b, false, {nx, y, nz}, ItemShovel);
          br.actionCd = 0.2f;
          return true;
        }
      return false;
    }
    br.stairAx = axes[pick][0];
    br.stairAz = axes[pick][1];
    br.stairCell = sc;
    if (world_.Solid(sc.x + br.stairAx, sc.y - 1, sc.z + br.stairAz)) {
      br.stairStage = 3;  // ground (or an old step) already there
      br.wander = 0;
      return true;
    }
    if (BotBuild(b, true, {sc.x + br.stairAx, sc.y, sc.z + br.stairAz}, ItemBlocks)) {
      br.stairStage = 1;
      br.actionCd = Rand(rng_, 0.1f, 0.2f);
    }
    return true;
  }
  const CellPos& s = br.stairCell;
  if (!(StandCell(b) == s)) {  // knocked away mid-step: start over from where we are
    br.stairStage = 0;
    return true;
  }
  CellPos helper{s.x + br.stairAx, s.y, s.z + br.stairAz};
  CellPos step{s.x + br.stairAx, s.y - 1, s.z + br.stairAz};
  if (br.stairStage == 1) {
    if (world_.Solid(step.x, step.y, step.z) || BotBuild(b, true, step, ItemBlocks)) {
      br.stairStage = 2;
      br.actionCd = Rand(rng_, 0.1f, 0.2f);
    } else if (CountItem(b, ItemBlocks) < 1) {
      br.stairStage = 2;  // out of blocks: take the helper back
    }
    return true;
  }
  if (br.stairStage == 2) {
    if (world_.Get(helper.x, helper.y, helper.z) != CellBuilt || BotBuild(b, false, helper, ItemShovel)) {
      br.stairStage = world_.Solid(step.x, step.y, step.z) ? 3 : 0;
      br.actionCd = Rand(rng_, 0.08f, 0.15f);
    }
    return true;
  }
  return true;
}

// Bridge toward goal at the current height: place the block in front, walk onto it (BotTick walks), repeat.
bool GameServer::BotBridge(ServerPlayer& b, const V3& goal) {
  BotBrain& br = b.brain;
  if (br.stairStage == 3) return true;
  if (!b.move.onGround || br.actionCd > 0) return true;
  CellPos sc = StandCell(b);
  if (!world_.Solid(sc.x, sc.y, sc.z)) return true;
  SnapToCell(b, sc);
  float dx = goal.x - (sc.x + 0.5f), dz = goal.z - (sc.z + 0.5f);
  int ax = 0, az = 0;
  if (std::fabs(dx) >= std::fabs(dz)) ax = dx > 0 ? 1 : -1;
  else az = dz > 0 ? 1 : -1;
  int nx = sc.x + ax, nz = sc.z + az;
  if (world_.Solid(nx, sc.y + 1, nz) || world_.Solid(nx, sc.y + 2, nz)) return false;  // wall in the way
  br.stairAx = ax;
  br.stairAz = az;
  br.stairCell = sc;
  if (!world_.Solid(nx, sc.y, nz)) {
    if (!BotBuild(b, true, {nx, sc.y, nz}, ItemBlocks)) return CountItem(b, ItemBlocks) > 0;
    br.actionCd = Rand(rng_, 0.08f, 0.16f);
  }
  br.stairStage = 3;
  return true;
}

ServerPlayer* GameServer::BotPickTarget(ServerPlayer& b) {
  BotBrain& br = b.brain;
  V3 eye = Eye(b);
  ServerPlayer* best = nullptr;
  float bestD = 1e9f;
  for (auto& kv : players_) {
    ServerPlayer& t = kv.second;
    if (t.id == b.id || !t.joined || !t.alive || !t.inRound || t.spawnProtect > 0) continue;
    V3 tc = t.move.pos + V3{0, 1.2f, 0};
    float d = Len(tc - eye);
    if (d > 45.0f) continue;
    if (t.id == br.target) d -= 6.0f;  // stick to the current target
    if (d >= bestD) continue;
    RayHit h = world_.Raycast(eye, Norm(tc - eye), Len(tc - eye));
    if (h.hit) continue;
    best = &t;
    bestD = d;
  }
  int id = best ? best->id : -1;
  if (id != br.target) {
    br.target = id;
    br.reaction = 0.3f + (1.0f - br.skill) * 0.8f + Rand(rng_, 0.0f, 0.3f);
  }
  return best;
}

// Fight t. True when the bot spends this decision fighting (aiming, shooting, swinging or chasing).
bool GameServer::BotFight(ServerPlayer& b, ServerPlayer& t) {
  BotBrain& br = b.brain;
  if (b.ctl != proto::CtlNormal) return true;  // knocked over / in a bubble: nothing to do until it ends
  if (BotUsePhysicsItem(b, &t)) return true;   // bots_physics.cpp
  V3 eye = Eye(b);
  V3 chest = t.move.pos + V3{0, 1.1f, 0};
  float d = Len(chest - eye);
  if (br.aimErrTimer <= 0) {
    float sd = 0.012f + (1.0f - br.skill) * 0.055f;
    std::normal_distribution<float> n(0.0f, sd);
    br.aimErrYaw = n(rng_);
    br.aimErrPitch = n(rng_) * 0.7f;
    br.aimErrTimer = Rand(rng_, 0.35f, 0.8f);
  }
  // close: melee with the best melee item (fists if none)
  if (d < 2.5f) {
    int item = BotFindItem(b, ItemSword) >= 0 ? ItemSword : (BotFindItem(b, ItemKnockStick) >= 0 ? ItemKnockStick : ItemNone);
    V3 to = chest - eye;
    br.yaw = YawOf(to);
    br.pitch = PitchOf(to);
    if (d > 1.5f) br.moveF = 1;
    if (br.reaction <= 0 && b.useCd <= 0) BotUseSlotItem(b, item, br.yaw, br.pitch);
    else if (int s = BotFindItem(b, item); s >= 0) b.held = s;
    return true;
  }
  // ranged
  for (const auto& r : kRanged) {
    if (d < r.minD || d > r.maxD || BotFindItem(b, r.item) < 0) continue;
    // lead the target a little (where it will be when the shot arrives)
    float flight = r.speed > 0 ? d / r.speed : 0.0f;
    V3 aimAt = chest + V3{t.move.vel.x, 0, t.move.vel.z} * (flight * br.skill);
    float pitch = r.speed > 0 ? SolvePitch(eye, aimAt, r.speed, r.up, r.gravity) : PitchOf(aimAt - eye);
    br.yaw = YawOf(aimAt - eye) + br.aimErrYaw;
    br.pitch = pitch + br.aimErrPitch;
    b.held = BotFindItem(b, r.item);
    if (br.reaction <= 0 && br.fireWait <= 0 && b.useCd <= 0) {
      BotUseSlotItem(b, r.item, br.yaw, br.pitch);
      br.fireWait = Rand(rng_, 0.1f, 0.5f) + (1.0f - br.skill) * 0.6f;
      if (r.item == ItemGrenade || r.item == ItemShockBomb) br.fireWait += 1.0f;
    }
    return true;
  }
  // only melee: chase when the target is on about the same level and close
  const int ground = World::GroundHeight(int(std::floor(b.move.pos.x)), int(std::floor(b.move.pos.z)));
  const bool high = ground <= 0 || b.move.pos.y - float(ground) > 3.6f;  // up there the bot bridges instead
  if (!high && d < 16.0f && std::fabs(t.move.pos.y - b.move.pos.y) < 1.6f) {
    BotGoTo(b, t.move.pos, 1.4f);
    V3 to = chest - eye;
    br.pitch = PitchOf(to);
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ decision (about 10 per second)
void GameServer::BotThink(ServerPlayer& b) {
  BotBrain& br = b.brain;
  br.moveF = br.moveR = 0;
  br.jump = br.sprint = false;
  const V3 feet = b.move.pos;
  // stuck detection for walking
  {
    V3 mv = feet - br.lastPos;
    mv.y = 0;
    br.stuck = (Len(mv) < 0.04f && br.lastMoveF) ? br.stuck + 0.1f : 0.0f;
    br.lastPos = feet;
  }
  const int gx = int(std::floor(feet.x)), gz = int(std::floor(feet.z));
  const int ground = World::GroundHeight(gx, gz);
  const float height = ground > 0 ? feet.y - float(ground) : 99.0f;
  const bool high = height > 3.6f;
  const V3 eye = Eye(b);

  // 1. heal and buffs
  if (b.hp < 65 && b.useCd <= 0 && (BotUseSlotItem(b, ItemMedkit, br.yaw, br.pitch) || BotUseSlotItem(b, ItemApple, br.yaw, br.pitch)))
    { br.lastMoveF = false; return; }
  for (int it : {ItemShieldPotion, ItemStrengthPotion, ItemSpeedPotion, ItemJumpPotion}) {
    const ItemInfo& info = GetItemInfo(it);
    if (b.buffs[info.buff] <= 0 && b.useCd <= 0 && BotUseSlotItem(b, it, br.yaw, br.pitch)) { br.lastMoveF = false; return; }
  }

  // 2. toxic gas: stay above the next rise
  const float needFeet = gasActive_ ? gasTarget_ + kGasStep - kEyeHeight + 1.2f : -1000.0f;
  const bool gasDanger = gasActive_ && feet.y < needFeet;
  const bool gasClose = gasActive_ && eye.y < gasLevel_ + 2.5f;
  if (gasClose) {
    br.stairStage = 0;
    if (BotTower(b, needFeet) || BotDigForBlocks(b)) { br.lastMoveF = false; return; }
  }

  // 3. fight
  ServerPlayer* t = BotPickTarget(b);
  if (t && br.stairStage != 3 && BotFight(b, *t)) { br.lastMoveF = br.moveF != 0; return; }

  if (gasDanger) {
    br.stairStage = 0;
    CellPos sc = StandCell(b);
    bool onTerrain = !high && world_.Get(sc.x, sc.y, sc.z) != CellBuilt;
    if (onTerrain && CountItem(b, ItemBlocks) < 26 && BotDigForBlocks(b)) { br.lastMoveF = false; return; }
    if (BotTower(b, needFeet) || BotDigForBlocks(b)) { br.lastMoveF = false; return; }
  }

  // 4. high up: get down (feather, warp orb, staircase), otherwise wait for items
  if (high && !gasActive_) {
    V3 center{0, feet.y, 0};
    if (b.buffs[BuffFeather] > 0) {
      BotGoTo(b, center, 3.0f);
      br.lastMoveF = br.moveF != 0;
      return;
    }
    if (b.useCd <= 0 && BotUseSlotItem(b, ItemFeatherPotion, br.yaw, br.pitch)) { br.lastMoveF = false; return; }
    if (height > 8.0f && BotFindItem(b, ItemWarpOrb) >= 0 && b.useCd <= 0) {
      float a = Rand(rng_, -kPi, kPi);
      V3 land{std::cos(a) * 6.0f, float(kGroundY) + 1.0f, std::sin(a) * 6.0f};
      float pitch = SolvePitch(eye, land, kWarpSpeed, 3.0f, kGrenadeGravity);
      BotUseSlotItem(b, ItemWarpOrb, YawOf(land - eye), pitch);
      br.lastMoveF = false;
      return;
    }
    // a melee fighter with enough blocks bridges over to the target; everyone else builds stairs down
    if (t && std::fabs(t->move.pos.y - feet.y) < 2.5f &&
        (BotFindItem(b, ItemSword) >= 0 || BotFindItem(b, ItemKnockStick) >= 0)) {
      V3 to = t->move.pos - feet;
      int cells = int(std::fabs(to.x) + std::fabs(to.z));
      if (CountItem(b, ItemBlocks) >= cells - 1 && BotBridge(b, t->move.pos)) { br.lastMoveF = br.moveF != 0; return; }
    }
    if (!BotDescend(b) && !BotFortify(b, true)) BotLookAround(b);
    br.lastMoveF = br.moveF != 0;
    return;
  }
  if (br.stairStage == 3) { br.lastMoveF = true; return; }
  br.stairStage = 0;

  // 5. on the ground: open crates (before the gas comes up), collect blocks, climb early, hunt
  if (!gasActive_ || feet.y > gasTarget_ + 3.0f) {
    int bestK = -1;
    float bestD = 1e9f;
    for (int k = 0; k < kCrateCount; ++k) {
      int x, y, z;
      World::CrateCell(k, x, y, z);
      if (world_.Get(x, y, z) != CellCrate) continue;
      float d = Len(V3{x + 0.5f, float(y), z + 0.5f} - feet);
      if (d < bestD) { bestD = d; bestK = k; }
    }
    if (bestK >= 0 && !high) {
      int x, y, z;
      World::CrateCell(bestK, x, y, z);
      V3 c{x + 0.5f, y + 0.5f, z + 0.5f};
      if (Len(c - eye) < 3.2f) BotBuild(b, false, {x, y, z}, ItemShovel);
      else BotGoTo(b, c, 1.6f);
      br.lastMoveF = br.moveF != 0;
      return;
    }
  }
  if (gasActive_) {
    if (CountItem(b, ItemBlocks) < 26 && BotDigForBlocks(b)) { br.lastMoveF = false; return; }
    if (BotTower(b, needFeet + kGasStep)) { br.lastMoveF = false; return; }
  }
  // builders put up cover once the crates are gone (and before the gas makes them tower)
  if (!high && br.builder && !gasActive_ && CountItem(b, ItemBlocks) >= 4 && (!t || Len(t->move.pos - feet) > 12.0f) &&
      (br.fortRound != roundNo_ || br.fortCell == StandCell(b)) && BotFortify(b, false)) { br.lastMoveF = false; return; }
  if (high) {
    // up on a tower above the gas: bridge toward the opponent, widen the spot, or at least stay alert
    if (t && CountItem(b, ItemBlocks) >= 4 && std::fabs(t->move.pos.y - feet.y) < 3.0f && BotBridge(b, t->move.pos)) {
      br.lastMoveF = br.moveF != 0;
      return;
    }
    if (!BotFortify(b, true)) BotLookAround(b);
    br.lastMoveF = false;
    return;
  }
  if (t) {
    BotGoTo(b, t->move.pos, 2.0f);
  } else {
    // nothing to do: stroll around the middle
    if (br.wander <= 0) {
      br.wander = Rand(rng_, 1.0f, 2.5f);
      float a = Rand(rng_, -kPi, kPi);
      br.wanderYaw = YawOf(V3{std::cos(a) * 10.0f, 0, std::sin(a) * 10.0f} - feet);
    }
    if (!high) BotGoTo(b, feet + ForwardFlat(br.wanderYaw) * 5.0f, 0.5f);
  }
  br.lastMoveF = br.moveF != 0;
}

// ------------------------------------------------------------------ every tick
void GameServer::BotTick(ServerPlayer& b) {
  BotBrain& br = b.brain;
  auto dec = [](float& v) { v = std::max(0.0f, v - kTickDt); };
  dec(br.actionCd); dec(br.reaction); dec(br.fireWait); dec(br.aimErrTimer); dec(br.wander); dec(br.hop);
  const bool frozen = state_ == proto::RoundState::Countdown;
  if (b.alive && !frozen) {
    br.think -= kTickDt;
    if (br.think <= 0) {
      br.think = Rand(rng_, 0.08f, 0.14f);
      BotThink(b);
    }
    // towering: place the block under the feet at the top of the jump
    if (br.towerTop > -1000 && !b.move.onGround && b.move.pos.y >= br.towerTop + 2.02f) {
      CellPos c{int(std::floor(b.move.pos.x)), br.towerTop + 1, int(std::floor(b.move.pos.z))};
      b.buildCd = 0;
      BotBuild(b, true, c, ItemBlocks);
      br.towerTop = -1000;
    }
    if (b.move.onGround && br.towerTop > -1000 && !br.jump) br.towerTop = -1000;
    // staircase: walk one block along the axis, stop exactly on the next step
    if (br.stairStage == 3) {
      const CellPos& s = br.stairCell;
      V3 goal{s.x + br.stairAx + 0.5f, b.move.pos.y, s.z + br.stairAz + 0.5f};
      float along = (b.move.pos.x - goal.x) * br.stairAx + (b.move.pos.z - goal.z) * br.stairAz;
      br.yaw = YawOf(V3{float(br.stairAx), 0, float(br.stairAz)});
      br.pitch = -0.6f;
      br.moveR = 0;
      br.sprint = false;
      if (along > -0.12f) {
        br.moveF = 0;
        b.move.pos.x = goal.x;
        b.move.pos.z = goal.z;
        b.move.vel.x = b.move.vel.z = 0;
        if (b.move.onGround) br.stairStage = 0;
      } else {
        br.moveF = 1;
      }
    }
  } else {
    br.moveF = br.moveR = 0;
    br.jump = false;
    br.stairStage = 0;
    br.towerTop = -1000;
  }
  PlayerInput in;
  in.seq = ++br.seq;
  in.moveF = br.moveF;
  in.moveR = br.moveR;
  in.buttons = uint8_t((br.jump ? BtnJump : 0) | (br.sprint ? BtnSprint : 0));
  in.yaw = br.yaw;
  in.pitch = std::clamp(br.pitch, -1.5f, 1.5f);
  b.inputs.push_back(in);
  while (b.inputs.size() > 3) b.inputs.pop_front();
}

void GameServer::UpdateBots() {
  for (auto& kv : players_)
    if (kv.second.joined && kv.second.bot && !kv.second.brain.dummy) BotTick(kv.second);
}

}  // namespace bf

// Native tests for the shared simulation (arena, movement + buffs, raycasts, items, protocol round trips).
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <vector>
#include "items.h"
#include "physics.h"
#include "protocol.h"
#include "world.h"

using namespace bf;
static int g_fail = 0;
#define CHECK(c)                                                         \
  do {                                                                   \
    if (!(c)) { std::printf("FAIL %s:%d  %s\n", __FILE__, __LINE__, #c); ++g_fail; } \
  } while (0)

namespace {
// Settle a player standing still for t seconds.
void Idle(MoveState& m, const World& w, float seconds, const MoveMods& mods = MoveMods{}) {
  PlayerInput in;
  for (int t = 0; t < int(seconds * kTickRate); ++t) StepPlayer(m, in, w, kTickDt, mods);
}
}  // namespace

int main() {
  World w;
  w.GenerateArena();

  // Every pillar: top block under the spawn point, air above it, high above the ground, distinct cells.
  for (int i = 0; i < kPillarCount; ++i) {
    V3 sp = World::SpawnPoint(i);
    int x = int(std::floor(sp.x)), y = int(std::floor(sp.y)), z = int(std::floor(sp.z));
    CHECK(w.Get(x, y - 1, z) == CellPillarTop);
    CHECK(!w.Solid(x, y, z) && !w.Solid(x, y + 1, z));
    CHECK(int(sp.y) == kPillarTop);                              // same height everywhere
    CHECK(std::fabs(std::hypot(sp.x, sp.z) - kPillarRadius) < 1.0f);  // evenly on one circle
    CHECK(World::GroundHeight(x, z) > 0);  // the pillar stands on the connected ground
    for (int j = 0; j < i; ++j) {
      V3 o = World::SpawnPoint(j);
      CHECK(std::fabs(o.x - sp.x) + std::fabs(o.z - sp.z) > 8.0f);
    }
    // spawn yaw looks toward the center
    V3 f = ForwardFlat(World::YawToCenter(sp));
    CHECK(Dot(f, Norm(V3{-sp.x, 0, -sp.z})) > 0.99f);
  }

  // Loot crates sit on the ground inside the pillar circle.
  for (int k = 0; k < kCrateCount; ++k) {
    int x, y, z;
    World::CrateCell(k, x, y, z);
    CHECK(w.Get(x, y, z) == CellCrate && w.Solid(x, y - 1, z) && !w.Solid(x, y + 1, z));
    CHECK(std::hypot(x + 0.5f, z + 0.5f) < kPillarRadius - 5);
  }
  CHECK(!IsMineable(CellPillar) && !IsMineable(CellPillarTop) && IsMineable(CellDirt) && IsMineable(CellCrate) &&
        !IsMineable(CellBedrock));
  {  // the arena center can never be dug through: its lowest cell is bedrock
    World b;
    b.GenerateArena();
    CHECK(b.Get(0, 0, 0) == CellBedrock && b.Get(5, 0, -3) == CellBedrock);
  }

  // Diff against a fresh arena lists exactly the changed cells.
  {
    World base, changed;
    base.GenerateArena();
    changed.GenerateArena();
    changed.Set(0, 2, 0, CellAir);
    changed.Set(0, 20, 0, CellBuilt);
    std::vector<CellChange> diff;
    changed.CollectChanges(base, diff);
    CHECK(diff.size() == 2);
  }

  // The ground is one connected piece: walk (flood fill) the top surface from the center.
  {
    const int N = kWorldSizeX;
    std::vector<char> seen(size_t(N) * N, 0);
    std::vector<int> stack;
    auto idx = [&](int x, int z) { return (z - kWorldMinZ) * N + (x - kWorldMinX); };
    int total = 0, reached = 0;
    for (int z = kWorldMinZ; z < kWorldMinZ + N; ++z)
      for (int x = kWorldMinX; x < kWorldMinX + N; ++x) total += World::GroundHeight(x, z) > 0;
    stack.push_back(idx(0, 0));
    seen[size_t(idx(0, 0))] = 1;
    while (!stack.empty()) {
      int i = stack.back();
      stack.pop_back();
      ++reached;
      int x = i % N + kWorldMinX, z = i / N + kWorldMinZ;
      const int d[4][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
      for (auto& o : d) {
        int nx = x + o[0], nz = z + o[1];
        if (nx < kWorldMinX || nz < kWorldMinZ || nx >= kWorldMinX + N || nz >= kWorldMinZ + N) continue;
        if (seen[size_t(idx(nx, nz))] || World::GroundHeight(nx, nz) <= 0) continue;
        seen[size_t(idx(nx, nz))] = 1;
        stack.push_back(idx(nx, nz));
      }
    }
    CHECK(total > 3000);
    CHECK(reached == total);
  }

  // Standing on a pillar is stable; a jump goes up and lands again.
  V3 sp = World::SpawnPoint(0);
  MoveState m;
  m.pos = sp;
  Idle(m, w, 1.0f);
  CHECK(std::fabs(m.pos.y - sp.y) < 1e-3f && m.onGround);
  PlayerInput in;
  in.buttons = BtnJump;
  float peak = 0;
  for (int t = 0; t < 120; ++t) {
    StepPlayer(m, in, w, kTickDt);
    in.buttons = 0;
    peak = std::max(peak, m.pos.y);
  }
  CHECK(peak > sp.y + 1.0f && peak < sp.y + 1.6f);
  CHECK(m.onGround);

  // Jump buff jumps higher; frozen (countdown) cannot jump or walk.
  MoveMods jump;
  jump.jump = kJumpBuff;
  m = MoveState{};
  m.pos = sp;
  m.onGround = true;
  in.buttons = BtnJump;
  peak = 0;
  for (int t = 0; t < 120; ++t) {
    StepPlayer(m, in, w, kTickDt, jump);
    in.buttons = 0;
    peak = std::max(peak, m.pos.y);
  }
  CHECK(peak > sp.y + 2.5f);
  MoveMods frozen;
  frozen.frozen = true;
  m = MoveState{};
  m.pos = sp;
  m.onGround = true;
  in = PlayerInput{};
  in.buttons = BtnJump;
  in.moveF = 1;
  for (int t = 0; t < 60; ++t) StepPlayer(m, in, w, kTickDt, frozen);
  CHECK(std::fabs(m.pos.x - sp.x) < 1e-3f && std::fabs(m.pos.y - sp.y) < 1e-3f);

  // Walking off the pillar falls to the ground far below; feather caps the falling speed.
  in = PlayerInput{};
  in.yaw = World::YawToCenter(sp);
  in.moveF = 1;
  m = MoveState{};
  m.pos = sp;
  float maxSpeed = 0;
  for (int t = 0; t < 60 * 6; ++t) {
    StepPlayer(m, in, w, kTickDt);
    maxSpeed = std::max(maxSpeed, -m.vel.y);
  }
  CHECK(m.onGround && m.pos.y < sp.y - 15);
  CHECK(maxSpeed > 20);
  MoveMods feather;
  feather.maxFall = kFeatherFall;
  m = MoveState{};
  m.pos = sp;
  maxSpeed = 0;
  for (int t = 0; t < 60 * 2; ++t) {
    StepPlayer(m, in, w, kTickDt, feather);
    maxSpeed = std::max(maxSpeed, -m.vel.y);
  }
  CHECK(maxSpeed < kFeatherFall + 1.0f);

  // Speed buff walks faster.
  in = PlayerInput{};
  in.moveF = 1;
  MoveMods fast;
  fast.speed = kSpeedBuff;
  MoveState a, b;
  a.pos = b.pos = {0.5f, float(World::GroundHeight(0, 0)), 0.5f};
  for (int t = 0; t < 30; ++t) { StepPlayer(a, in, w, kTickDt); StepPlayer(b, in, w, kTickDt, fast); }
  CHECK(std::fabs(b.vel.z) > std::fabs(a.vel.z) * 1.2f);

  // A built wall stops movement.
  int gy = World::GroundHeight(10, 0);
  w.Set(13, gy, 0, CellBuilt);
  w.Set(13, gy + 1, 0, CellBuilt);
  m = MoveState{};
  m.pos = {10.5f, float(gy), 0.5f};
  in = PlayerInput{};
  in.yaw = -kPi / 2;  // forward = (-sin yaw, -cos yaw) = (1, 0)
  in.moveF = 1;
  for (int t = 0; t < 120; ++t) StepPlayer(m, in, w, kTickDt);
  CHECK(m.pos.x < 13.0f - kPlayerHalfWidth + 0.01f && m.pos.x > 12.0f);

  // Walking off the outer rim falls into the void.
  m = MoveState{};
  m.pos = {30.5f, float(World::GroundHeight(30, 5)), 5.5f};  // beside the pillar circle, walking outward
  bool died = false;
  for (int t = 0; t < 60 * 10 && !died; ++t) { StepPlayer(m, in, w, kTickDt); died = m.pos.y < kVoidY; }
  CHECK(died);

  // Raycast down onto a pillar top hits it with an upward normal.
  RayHit h = w.Raycast({sp.x, sp.y + 5, sp.z}, {0, -1, 0}, 40);
  CHECK(h.hit && h.cell.y == int(sp.y) - 1 && h.normal.y == 1);

  // Item table sanity
  int total = 0;
  for (const auto& d : kDropTable) {
    CHECK(d.item > ItemNone && d.item < ItemCount && d.count > 0 && d.weight > 0);
    CHECK(d.count <= GetItemInfo(d.item).maxStack);
    total += d.weight;
  }
  CHECK(total > 0);
  for (int i = ItemSpeedPotion; i <= ItemStrengthPotion; ++i) CHECK(GetItemInfo(i).buff == i - ItemSpeedPotion);

  // Protocol round trips
  proto::Inputs ins;
  PlayerInput pi; pi.seq = 7; pi.moveF = 1; pi.moveR = -1; pi.buttons = 3; pi.yaw = 1.25f; pi.pitch = -0.5f;
  ins.list.push_back(pi);
  auto p = proto::Parse(proto::Encode(ins));
  proto::Inputs back;
  CHECK(p.ok && p.type == "in" && proto::Decode(p.j, back) && back.list.size() == 1);
  CHECK(back.list[0].seq == 7 && back.list[0].moveR == -1 && std::fabs(back.list[0].yaw - 1.25f) < 1e-3f);
  CHECK(!proto::Parse("{not json").ok);
  proto::Build bad;
  CHECK(!proto::Decode(proto::Parse("{\"t\":\"bld\",\"pl\":1,\"c\":[1,\"x\",3]}").j, bad));
  proto::Use u;
  CHECK(!proto::Decode(proto::Parse("{\"t\":\"use\",\"s\":9,\"y\":0,\"p\":0}").j, u));  // slot out of range
  CHECK(proto::Decode(proto::Parse("{\"t\":\"use\",\"s\":8,\"y\":0.5,\"p\":0.1}").j, u) && u.slot == 8);

  proto::Snapshot snap;
  snap.tick = 99; snap.ack = 5;
  snap.me.inv[2] = {ItemGrenade, 2};
  snap.me.buffLeft[BuffJump] = 12.5f;
  snap.round.state = 2; snap.round.round = 3; snap.round.nextItem = 41.5f; snap.round.alive = 2;
  proto::PlayerSnap ps; ps.id = 4; ps.held = ItemSword; ps.wins = 2; ps.buffs = 5;
  snap.players.push_back(ps);
  snap.projectiles.push_back({1, ItemWarpOrb, V3{1, 2, 3}});
  auto ps2 = proto::Parse(proto::Encode(snap));
  proto::Snapshot sb;
  CHECK(ps2.ok && proto::Decode(ps2.j, sb));
  CHECK(sb.me.inv[2].item == ItemGrenade && sb.me.inv[2].count == 2 && sb.me.inv[0].count == 0);
  CHECK(std::fabs(sb.me.buffLeft[BuffJump] - 12.5f) < 1e-3f);
  CHECK(sb.round.state == 2 && sb.round.round == 3 && sb.round.alive == 2 && std::fabs(sb.round.nextItem - 41.5f) < 1e-3f);
  CHECK(sb.players.size() == 1 && sb.players[0].held == ItemSword && sb.players[0].wins == 2 && sb.players[0].buffs == 5);
  CHECK(sb.projectiles.size() == 1 && sb.projectiles[0].kind == ItemWarpOrb);

  std::printf(g_fail ? "shared_tests: %d FAILED\n" : "shared_tests: all passed\n", g_fail);
  return g_fail ? 1 : 0;
}

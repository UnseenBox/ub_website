// Training room (first-time players): a small course beside pillar 0, a target dummy, items handed out by the
// tutorial steps. Same server, same rules and physics as a real match; only the round flow is switched off.
#include <cmath>
#include "game_server.h"

namespace bf {

namespace {
// Course layout (world cells). Pillar 0 sits at (cx, cz); its top surface is y = kPillarTop.
//  - main deck: 7x7 at y = top-1, centered on the pillar (permanent: CellPillarTop, cannot be dug or blown up)
//  - lower deck: 3x3 at y = top-7, west of the main deck (drop down = a small fall; build back up from it)
//  - the dummy stands on the east side of the main deck
constexpr int kDeckHalf = 3;
constexpr int kLowerDrop = 6;
}  // namespace

void GameServer::StartTraining() {
  training_ = true;
  botFill_ = false;
  int cx, cz;
  World::PillarCell(0, cx, cz);
  const int top = World::PillarTop(0);
  for (int dz = -kDeckHalf; dz <= kDeckHalf; ++dz)
    for (int dx = -kDeckHalf; dx <= kDeckHalf; ++dx) world_.Set(cx + dx, top - 1, cz + dz, CellPillarTop);
  const int ly = top - 1 - kLowerDrop;
  for (int dz = -1; dz <= 1; ++dz)
    for (int dx = -6; dx <= -4; ++dx) world_.Set(cx + dx, ly, cz + dz, CellPillarTop);
  // the dummy
  AddBot();
  for (auto& kv : players_)
    if (kv.second.bot) {
      kv.second.brain.dummy = true;
      kv.second.name = "Target Dummy";
      PlaceTraining(kv.second);
    }
}

void GameServer::PlaceTraining(ServerPlayer& p) {
  int cx, cz;
  World::PillarCell(0, cx, cz);
  if (p.bot) {
    p.move.pos = {cx + 2.5f, float(World::PillarTop(0)), cz + 0.5f};
    p.yaw = World::YawToCenter(World::SpawnPoint(0)) + kPi;  // faces the player's spawn
  } else {
    p.move.pos = {cx + 0.5f - 1.0f, float(World::PillarTop(0)), cz + 0.5f};
    p.yaw = -kPi * 0.5f;  // looking at the dummy (+X)
  }
  p.move.vel = {0, 0, 0};
  p.move.onGround = true;
  p.fallStartY = p.move.pos.y;
}

void GameServer::HandleTutorial(ServerPlayer& p, int step) {
  if (!training_ || !p.alive) return;
  // items for the steps that need them (client/src/game/client_tutorial.cpp)
  auto give = [&](int item, int n) {
    for (const auto& sl : p.inv)
      if (sl.item == item && sl.count >= n) return;  // already has it (a repeated message after a respawn)
    AddItem(p, item, n);
    proto::EventMsg e;
    e.kind = proto::EventKind::ItemGet;
    e.a = p.id;
    e.b = item;
    e.n = n;
    Event(e);
  };
  switch (step) {
    case 5: give(ItemApple, 1); break;
    case 6: give(ItemBlocks, 16); break;
    case 7: give(ItemGustCannon, 6); break;
    case 8: give(ItemAirbag, 1); p.airbagUsed = false; break;
    default: break;
  }
}

}  // namespace bf

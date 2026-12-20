// Training room (first-time players): a small course beside pillar 0, a target dummy, items handed out by the
// tutorial steps. Same server, same rules and physics as a real match; only the round flow is switched off.
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include "game_server.h"

namespace bf {

namespace {
// Course layout (world cells). Pillar 0 sits at (cx, cz); its top surface is y = kPillarTop.
//  - main deck: 7x7 at y = top-1, centered on the pillar (permanent: CellPillarTop, cannot be dug or blown up)
//  - three dirt blocks on its +Z edge to learn digging (put back when the dig step starts again)
//  - lower deck: 5x5 at y = top-7, west of the main deck (drop down = a small fall; build back up from it)
//  - the dummy stands on the east side of the main deck
constexpr int kDeckHalf = 3;
constexpr int kLowerDrop = 6;
constexpr int kLowerX0 = -8, kLowerX1 = -4, kLowerHalfZ = 2;
constexpr float kRescueDrop = 10.0f;  // this far below the deck = off the course: back to where the step starts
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
  for (int dz = -kLowerHalfZ; dz <= kLowerHalfZ; ++dz)
    for (int dx = kLowerX0; dx <= kLowerX1; ++dx) world_.Set(cx + dx, ly, cz + dz, CellPillarTop);
  for (int i = 0; i < kTrainDirtCount; ++i) world_.Set(cx + kTrainDirtX + i, top, cz + kTrainDirtZ, CellDirt);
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
  const float top = float(World::PillarTop(0));
  if (p.bot) {
    p.move.pos = {cx + 2.5f, top, cz + 0.5f};
    p.yaw = World::YawToCenter(World::SpawnPoint(0)) + kPi;  // faces the player's spawn
  } else if (p.trainStep == kTrainHeal || p.trainStep == kTrainBuild) {  // these two happen on the lower deck
    p.move.pos = {cx + (kLowerX0 + kLowerX1 + 1) * 0.5f, top - kLowerDrop, cz + 0.5f};
    p.yaw = -kPi * 0.5f;
  } else {
    p.move.pos = {cx + 0.5f - 1.0f, top, cz + 0.5f};
    p.yaw = -kPi * 0.5f;  // looking at the dummy (+X)
  }
  p.move.vel = {0, 0, 0};
  p.move.onGround = true;
  p.fallStartY = p.move.pos.y;
}

// Fell off the course (only the airbag step wants that): no death, straight back to where the step starts.
void GameServer::RescueTraining(ServerPlayer& p) {
  if (!training_ || p.bot || !p.alive || p.trainStep == kTrainFall) return;
  if (p.move.pos.y > float(World::PillarTop(0)) - kRescueDrop) return;
  proto::EventMsg e;
  e.kind = proto::EventKind::Warp;
  e.a = p.id;
  e.p = p.move.pos;
  PlaceTraining(p);
  e.q = p.move.pos;
  Event(e);
}

void GameServer::HandleTutorial(ServerPlayer& p, int step) {
  if (!training_ || !p.alive || step < 0 || step > kTrainFall) return;
  p.trainStep = step;
  // items for the steps that need them (client/src/game/client_tutorial.cpp)
  auto give = [&](int item, int n) {
    for (const auto& sl : p.inv)
      if (sl.item == item && sl.count >= n) return false;  // already has it (a repeated message after a respawn)
    AddItem(p, item, n);
    proto::EventMsg e;
    e.kind = proto::EventKind::ItemGet;
    e.a = p.id;
    e.b = item;
    e.n = n;
    Event(e);
    return true;
  };
  switch (step) {
    case kTrainDig: {
      int cx, cz;
      World::PillarCell(0, cx, cz);
      const int top = World::PillarTop(0);
      for (int i = 0; i < kTrainDirtCount; ++i)
        if (!world_.Solid(cx + kTrainDirtX + i, top, cz + kTrainDirtZ)) SetCell(cx + kTrainDirtX + i, top, cz + kTrainDirtZ, CellDirt);
      break;
    }
    case kTrainHeal:
      if (give(ItemApple, 1)) p.hp = std::min(p.hp, kTrainHealHp);  // always hurt enough to see the apple work
      break;
    case kTrainBuild: give(ItemBlocks, 16); break;
    case kTrainPush: {
      give(ItemGustCannon, 6);
      // the tower stands away from the main deck: close the gap, so nobody is stuck on top of it
      int cx, cz;
      World::PillarCell(0, cx, cz);
      const int top = World::PillarTop(0), x = int(std::floor(p.move.pos.x)), z = int(std::floor(p.move.pos.z));
      if (p.move.pos.y > float(top) - 0.5f && std::abs(z - cz) <= kDeckHalf && x >= cx + kLowerX0 - 1)
        for (int i = x + 1; i < cx - kDeckHalf; ++i)
          if (!world_.Solid(i, top - 1, z)) SetCell(i, top - 1, z, CellBuilt);
      break;
    }
    case kTrainFall: give(ItemAirbag, 1); p.airbagUsed = false; break;
    default: break;
  }
}

}  // namespace bf

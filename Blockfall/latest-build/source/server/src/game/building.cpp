// Block placement / removal / mining validation. Placing uses blocks from the held stack. Removing a
// player-built block (any item) or mining terrain (shovel) gives the block back; a shovel opens loot crates.
#include <cmath>
#include "game_server.h"

namespace bf {

void GameServer::SetCell(int x, int y, int z, uint8_t v) {
  world_.Set(x, y, z, v);
  proto::BlockChange bc;
  bc.cell = {x, y, z};
  bc.value = v;
  net_.broadcast(proto::Encode(bc));
}

void GameServer::HandleBuild(ServerPlayer& p, const proto::Build& m) {
  if (!p.alive || state_ == proto::RoundState::Countdown) return;
  if (m.place ? p.buildCd > 0 : p.digCd > 0) return;
  const int placeCell = PlacedCell(p.HeldItem());
  if (m.place && placeCell == 0) return;             // placing needs blocks in hand; removing works with any item
  const CellPos c = m.cell;
  if (!world_.InBounds(c.x, c.y, c.z)) return;
  V3 center{c.x + 0.5f, c.y + 0.5f, c.z + 0.5f};
  if (Len(center - Eye(p)) > kBuildRange + 0.9f) return;  // + half cell diagonal tolerance

  uint8_t cur = world_.Get(c.x, c.y, c.z);
  if (m.place) {
    if (cur != CellAir) return;                          // no overlapping
    if (world_.BuiltCount() >= kMaxBuiltBlocks) return;
    bool supported = world_.Solid(c.x + 1, c.y, c.z) || world_.Solid(c.x - 1, c.y, c.z) ||
                     world_.Solid(c.x, c.y + 1, c.z) || world_.Solid(c.x, c.y - 1, c.z) ||
                     world_.Solid(c.x, c.y, c.z + 1) || world_.Solid(c.x, c.y, c.z - 1);
    if (!supported) return;                              // must attach to an existing face
    V3 bmn{float(c.x), float(c.y), float(c.z)}, bmx{c.x + 1.0f, c.y + 1.0f, c.z + 1.0f};
    for (const auto& kv : players_) {                    // never inside a player
      const ServerPlayer& t = kv.second;
      if (!t.joined || !t.alive) continue;
      V3 mn = PlayerBoxMin(t.move.pos), mx = PlayerBoxMax(t.move.pos);
      const float e = 0.01f;
      if (bmn.x < mx.x - e && bmx.x > mn.x + e && bmn.y < mx.y - e && bmx.y > mn.y + e && bmn.z < mx.z - e &&
          bmx.z > mn.z + e)
        return;
    }
    ConsumeHeld(p);
    ++p.stat[StatPlaced];
    world_.AdjustBuiltCount(1);
    SetCell(c.x, c.y, c.z, uint8_t(placeCell));
  } else {
    const bool shovel = p.HeldItem() == ItemShovel;
    // breaking takes time: the client holds the button for DigTime (x2 without a shovel on built blocks);
    // the server allows the next break only after most of that time (kDigServerSlack)
    if (IsMineable(cur) && (IsBuiltBlock(cur) || shovel)) ++p.stat[StatDug];
    const float digT = DigTime(cur) * ((shovel || !IsBuiltBlock(cur)) ? 1.0f : 2.0f) * kDigServerSlack;
    if (IsBuiltBlock(cur)) {
      RemoveBlocks({c});
      p.digCd = digT;
      AddItem(p, cur == CellReinforced ? ItemReinforced : cur == CellAnchor ? ItemAnchor : ItemBlocks, 1);
      return;
    } else if (shovel && cur == CellCrate) {
      OpenCrate(p, c);
      p.digCd = digT;
      return;
    } else if (shovel && IsMineable(cur)) {              // terrain: dirt, grass, sand, stone, wood, leaves
      SetCell(c.x, c.y, c.z, CellAir);
      AddItem(p, ItemBlocks, 1);
      SupportCheck({c});                                 // built blocks resting on this dirt may fall
      p.digCd = digT;
      return;
    } else {
      return;                                            // pillars are permanent; terrain needs a shovel
    }
  }
  p.buildCd = kBuildCooldown;
}

void GameServer::OpenCrate(ServerPlayer& p, const CellPos& c) {
  SetCell(c.x, c.y, c.z, CellAir);
  int total = 0;
  for (const auto& d : kCrateLoot) total += d.weight;
  int r = std::uniform_int_distribution<int>(0, total - 1)(rng_);
  const DropEntry* pick = &kCrateLoot[0];
  for (const auto& d : kCrateLoot) {
    if (r < d.weight) { pick = &d; break; }
    r -= d.weight;
  }
  bool ok = AddItem(p, pick->item, pick->count);
  proto::EventMsg e;
  e.kind = proto::EventKind::CrateOpen;
  e.a = p.id;
  e.b = pick->item;
  e.n = ok ? pick->count : 0;
  e.p = {c.x + 0.5f, c.y + 0.5f, c.z + 0.5f};
  Event(e);
  // (2026-12) the gas now comes on the match clock (gather -> warning -> gas), not from the first crate
}

}  // namespace bf

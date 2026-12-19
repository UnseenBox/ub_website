// Bot use of the physics items that need more than "aim and fire" (written by a worker, reviewed by Claude).
#include <cmath>
#include "game_server.h"

namespace bf {

namespace {

// Yaw / pitch that look along d (copies of the file-local helpers in bots.cpp; see DirFromYawPitch).
float YawOf(const V3& d) { return std::atan2(-d.x, -d.z); }
float PitchOf(const V3& d) { return std::atan2(d.y, std::sqrt(d.x * d.x + d.z * d.z)); }

}  // namespace

bool GameServer::BotUsePhysicsItem(ServerPlayer& b, ServerPlayer* t) {
  const V3 eye = Eye(b);

  // 1. Escape the toxic gas with the Bubble Cannon: shoot a bubble straight up and jump into it.
  // Runs even when the use / reaction cooldowns are not ready (the item use itself checks the cooldown).
  if (gasActive_ && b.move.pos.y < gasLevel_ + 2.0f && BotFindItem(b, ItemBubbleCannon) >= 0) {
    if (BotUseSlotItem(b, ItemBubbleCannon, b.brain.yaw, 1.3f)) {
      b.brain.jump = true;
      return true;
    }
  }

  const bool ready = b.useCd <= 0 && b.brain.reaction <= 0;

  // 2. Gravity Gun while holding a block: launch it at the target's chest, pitching up a bit to beat the drop.
  if (ready && b.grabbed != 0 && t != nullptr) {
    V3 chest = t->move.pos + V3{0, 1.1f, 0};
    float dist = Len(chest - eye);
    if (dist < 22.0f) {
      V3 to = chest - eye;
      float pitch = PitchOf(to) + 0.02f * dist;
      if (BotUseSlotItem(b, ItemGravityGun, YawOf(to), pitch)) return true;
    }
  }

  // 3. Gravity Gun with nothing held: sweep eight rays around the view for a plain built block, grab it.
  if (ready && b.grabbed == 0 && t != nullptr && BotFindItem(b, ItemGravityGun) >= 0) {
    V3 chest = t->move.pos + V3{0, 1.1f, 0};
    if (Len(chest - eye) < 22.0f) {
      for (int k = 0; k < 8; ++k) {
        float yaw = b.brain.yaw + float(k) * kPi / 4.0f;
        float pitch = -0.35f;
        V3 dir = DirFromYawPitch(yaw, pitch);
        RayHit h = world_.Raycast(eye, dir, 6.5f);
        if (h.hit && world_.Get(h.cell.x, h.cell.y, h.cell.z) == CellBuilt) {
          if (BotUseSlotItem(b, ItemGravityGun, yaw, pitch)) return true;
        }
      }
    }
  }

  // 4. Tower Charge: stick it on a built block of the target's column that we can reach.
  if (ready && t != nullptr && BotFindItem(b, ItemTowerCharge) >= 0) {
    const int tx = int(std::floor(t->move.pos.x));
    const int tz = int(std::floor(t->move.pos.z));
    const int ty = int(std::floor(t->move.pos.y));
    if (IsBuiltBlock(world_.Get(tx, ty - 1, tz))) {
      for (int y = ty - 1; y >= 0; --y) {
        uint8_t v = world_.Get(tx, y, tz);
        if (IsBuiltBlock(v)) {
          V3 center{tx + 0.5f, y + 0.5f, tz + 0.5f};
          V3 to = center - eye;
          if (Len(to) < 5.5f && BotUseSlotItem(b, ItemTowerCharge, YawOf(to), PitchOf(to))) return true;
        } else if (IsSolid(v)) {
          break;  // hit solid terrain under the built column: stop looking
        }
      }
    }
  }

  // 5. Nothing to do with a physics item this decision.
  return false;
}

}  // namespace bf

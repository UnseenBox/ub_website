// Voxel world shared by server (authoritative) and client (prediction + rendering).
#pragma once
#include <cstdint>
#include <vector>
#include "constants.h"
#include "vec3.h"

namespace bf {

// Cell values
enum Cell : uint8_t {
  CellAir = 0,
  CellDirt = 1,
  CellStone = 2,
  CellBuilt = 3,       // player-placed block (removable)
  CellGrass = 4,       // ground surface
  CellWood = 5,        // tree trunks
  CellLeaves = 6,      // tree tops
  CellPillar = 7,      // spawn pillar shaft
  CellPillarTop = 8,   // spawn pillar top block
  CellSand = 9,        // ground rim
  CellCrate = 10,      // loot crate (shovel breaks it, gives one good item)
  CellBedrock = 11,    // bottom layer of the island: cannot be dug, so the arena never gets a hole
  CellReinforced = 12, // player-built, heavier: takes 3 hits / survives the edge of a blast
  CellAnchor = 13,     // player-built: holds up a small loose structure for a few seconds
  CellAirbag = 14,     // temporary airbag cushion (emergency airbag item); bouncy, disappears by itself
  CellCount = 15,
};
// Pillars and bedrock cannot be mined; everything else solid can (built blocks with any item, the rest with a shovel).
inline bool IsMineable(uint8_t c) { return c != CellAir && c != CellPillar && c != CellPillarTop && c != CellBedrock && c != CellAirbag; }


inline bool IsSolid(uint8_t c) { return c != CellAir; }
inline bool IsBuiltBlock(uint8_t c) { return c == CellBuilt || c == CellReinforced || c == CellAnchor; }
// Seconds of holding the shovel to break a cell (0 = cannot be dug). Other items take twice as long on built blocks.
inline float DigTime(uint8_t c) {
  switch (c) {
    case CellLeaves: return 0.20f;
    case CellGrass: case CellDirt: case CellSand: return 0.35f;
    case CellBuilt: return 0.30f;
    case CellCrate: return 0.45f;
    case CellWood: return 0.50f;
    case CellStone: return 0.65f;
    case CellAnchor: return 0.80f;
    case CellReinforced: return 1.10f;
    default: return 0.0f;
  }
}
inline bool IsPermanent(uint8_t c) { return c != CellAir && !IsBuiltBlock(c) && c != CellAirbag; }

struct CellPos { int x = 0, y = 0, z = 0; };   // world-space integer cell coordinates
inline bool operator==(const CellPos& a, const CellPos& b) { return a.x == b.x && a.y == b.y && a.z == b.z; }
struct CellChange { CellPos cell; uint8_t value = 0; };

struct RayHit {
  bool hit = false;
  CellPos cell;       // solid cell that was hit
  CellPos normal;     // face normal (-1/0/1 per axis) of the face entered
  float dist = 0;
};

class World {
 public:
  World();
  void GenerateArena();                 // deterministic: same result on server and client

  bool InBounds(int x, int y, int z) const {
    return x >= kWorldMinX && x < kWorldMinX + kWorldSizeX && y >= kWorldMinY && y < kWorldMinY + kWorldSizeY &&
           z >= kWorldMinZ && z < kWorldMinZ + kWorldSizeZ;
  }
  uint8_t Get(int x, int y, int z) const {
    if (!InBounds(x, y, z)) return CellAir;
    return cells_[Index(x, y, z)];
  }
  void Set(int x, int y, int z, uint8_t v) {
    if (InBounds(x, y, z)) cells_[Index(x, y, z)] = v;
  }
  bool Solid(int x, int y, int z) const { return IsSolid(Get(x, y, z)); }

  // True when the axis-aligned box [mn, mx] overlaps any solid cell.
  bool BoxOverlapsSolid(const V3& mn, const V3& mx) const;
  // DDA voxel ray cast. dir must be normalized.
  RayHit Raycast(const V3& origin, const V3& dir, float maxDist) const;

  int BuiltCount() const { return builtCount_; }
  void AdjustBuiltCount(int d) { builtCount_ += d; }
  // Collect all player-built cells (for initial sync).
  void CollectBuilt(std::vector<CellPos>& out) const;

  static V3 SpawnPoint(int pillar);     // feet position on top of a pillar
  static void PillarCell(int pillar, int& cx, int& cz);
  static int PillarTop(int pillar);     // world y of the walkable top surface of a pillar
  static int GroundHeight(int x, int z);// surface y of the ground column (0 = no ground there)
  static void CrateCell(int crate, int& x, int& y, int& z);  // loot crate positions (deterministic)
  // Cells that differ from `base` (used to sync late joiners: mined terrain, built blocks, opened crates).
  void CollectChanges(const World& base, std::vector<CellChange>& out) const;
  // Yaw that looks from position p toward the arena center.
  static float YawToCenter(const V3& p);

 private:
  static int Index(int x, int y, int z) {
    return ((y - kWorldMinY) * kWorldSizeZ + (z - kWorldMinZ)) * kWorldSizeX + (x - kWorldMinX);
  }
  std::vector<uint8_t> cells_;
  int builtCount_ = 0;
};

} // namespace bf

#include "world.h"
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <limits>

namespace bf {

World::World() : cells_(size_t(kWorldSizeX) * kWorldSizeY * kWorldSizeZ, CellAir) {}

namespace {
unsigned Hash2(int a, int b) {
  unsigned h = unsigned(a) * 73856093u ^ unsigned(b) * 83492791u;
  h ^= h >> 13;
  h *= 0x5bd1e995u;
  return h ^ (h >> 15);
}
// Edge radius of the ground disc in direction (x, z): a rough, natural-looking outline.
float EdgeRadius(float x, float z) {
  float a = std::atan2(z, x);
  return kGroundRadius + 2.2f * std::sin(3 * a + 0.7f) + 1.4f * std::sin(5 * a + 2.1f) + 0.8f * std::sin(9 * a);
}
}  // namespace

// All pillars stand evenly on one circle and have the same height, so every spawn mirrors the others.
// The cell is picked by rounding the point on the circle; with 10 pillars at 36 degree steps the results
// are mirror images of each other (x/z symmetric) because cos/sin of those angles are symmetric.
void World::PillarCell(int pillar, int& cx, int& cz) {
  float a = (float(pillar) / kPillarCount) * 2.0f * kPi;
  cx = int(std::floor(kPillarRadius * std::cos(a)));
  cz = int(std::floor(kPillarRadius * std::sin(a)));
}

int World::PillarTop(int /*pillar*/) { return kPillarTop; }

// Five crates on a small circle around the center, rotated half a step against the pillars.
void World::CrateCell(int crate, int& x, int& y, int& z) {
  float a = (float(crate) / kCrateCount) * 2.0f * kPi + kPi / kPillarCount;
  x = int(std::floor(kCrateRadius * std::cos(a)));
  z = int(std::floor(kCrateRadius * std::sin(a)));
  y = GroundHeight(x, z);
}

V3 World::SpawnPoint(int pillar) {
  int cx, cz;
  PillarCell(pillar, cx, cz);
  return {cx + 0.5f, float(PillarTop(pillar)), cz + 0.5f};
}

float World::YawToCenter(const V3& p) {
  // forward = (-sin yaw, -cos yaw) must point toward -p
  if (std::fabs(p.x) + std::fabs(p.z) < 1e-3f) return 0;
  return std::atan2(p.x, p.z);
}

int World::GroundHeight(int x, int z) {
  float fx = x + 0.5f, fz = z + 0.5f;
  float r = std::sqrt(fx * fx + fz * fz);
  float edge = EdgeRadius(fx, fz);
  if (r > edge) return 0;
  if (r > edge - 3.0f) return kGroundY;  // flat sandy rim
  // gentle hills, 0..2 blocks above the base level
  float h = 1.6f * std::sin(fx * 0.13f + 1.0f) * std::cos(fz * 0.11f - 0.5f) + 1.2f * std::sin((fx + fz) * 0.07f);
  int extra = int(std::lround(h));
  if (extra < 0) extra = 0;
  if (extra > 2) extra = 2;
  return kGroundY + extra;
}

void World::GenerateArena() {
  std::fill(cells_.begin(), cells_.end(), CellAir);
  builtCount_ = 0;

  // 1) connected ground: grass on top, dirt below, stone core, unbreakable bedrock at the bottom of every column;
  //    thinner toward the rim (floating island look)
  for (int z = kWorldMinZ; z < kWorldMinZ + kWorldSizeZ; ++z)
    for (int x = kWorldMinX; x < kWorldMinX + kWorldSizeX; ++x) {
      int top = GroundHeight(x, z);
      if (top <= 0) continue;
      float fx = x + 0.5f, fz = z + 0.5f;
      float inside = EdgeRadius(fx, fz) - std::sqrt(fx * fx + fz * fz);  // distance to the rim
      int bottom = inside < 1.5f ? top - 2 : (inside < 3.0f ? top - 3 : 0);
      if (bottom < 0) bottom = 0;
      bool rim = inside < 3.0f;
      for (int y = bottom; y < top; ++y) {
        uint8_t c = CellDirt;
        if (y == top - 1) c = rim ? CellSand : CellGrass;
        else if (y == bottom) c = CellBedrock;  // the lowest cell of every column: digging stops here
        else if (y < kGroundY - 2) c = CellStone;
        Set(x, y, z, c);
      }
    }

  // 2) pillars: 1x1 shafts from the bottom of the world up to their top block
  int px[kPillarCount], pz[kPillarCount];
  for (int i = 0; i < kPillarCount; ++i) {
    PillarCell(i, px[i], pz[i]);
    int top = PillarTop(i);
    for (int y = 0; y < top - 1; ++y) Set(px[i], y, pz[i], CellPillar);
    Set(px[i], top - 1, pz[i], CellPillarTop);
  }
  // 3) loot crates
  int crx[kCrateCount], crz[kCrateCount];
  for (int k = 0; k < kCrateCount; ++k) {
    int y;
    CrateCell(k, crx[k], y, crz[k]);
    Set(crx[k], y, crz[k], CellCrate);
  }
  auto nearPillar = [&](int x, int z, int d) {
    for (int i = 0; i < kPillarCount; ++i)
      if (std::abs(x - px[i]) <= d && std::abs(z - pz[i]) <= d) return true;
    for (int k = 0; k < kCrateCount; ++k)
      if (std::abs(x - crx[k]) <= d && std::abs(z - crz[k]) <= d) return true;
    return false;
  };

  // 4) trees and rocks for cover (deterministic positions)
  int placed = 0;
  for (int k = 0; k < 200 && placed < 14; ++k) {
    unsigned h = Hash2(k, 911);
    int x = int(h % 64) - 32, z = int((h >> 8) % 64) - 32;
    float r = std::sqrt(float(x * x + z * z));
    if (r > kGroundRadius - 7 || r < 5 || nearPillar(x, z, 4)) continue;
    int s = GroundHeight(x, z);
    if (s <= 0 || Get(x, s, z) != CellAir) continue;
    if (placed % 2 == 0) {  // tree: trunk 4, leaves 3x3x2 + cross on top
      for (int y = s; y < s + 4; ++y) Set(x, y, z, CellWood);
      for (int y = s + 2; y <= s + 3; ++y)
        for (int dz = -1; dz <= 1; ++dz)
          for (int dx = -1; dx <= 1; ++dx)
            if (dx || dz) Set(x + dx, y, z + dz, CellLeaves);
      Set(x, s + 4, z, CellLeaves);
      Set(x + 1, s + 4, z, CellLeaves); Set(x - 1, s + 4, z, CellLeaves);
      Set(x, s + 4, z + 1, CellLeaves); Set(x, s + 4, z - 1, CellLeaves);
    } else {  // rock: 2x2 base + 1 on top
      for (int dz = 0; dz <= 1; ++dz)
        for (int dx = 0; dx <= 1; ++dx) Set(x + dx, GroundHeight(x + dx, z + dz), z + dz, CellStone);
      Set(x, s + 1, z, CellStone);
    }
    ++placed;
  }
}

bool World::BoxOverlapsSolid(const V3& mn, const V3& mx) const {
  const float e = 1e-4f;
  int x0 = int(std::floor(mn.x + e)), x1 = int(std::floor(mx.x - e));
  int y0 = int(std::floor(mn.y + e)), y1 = int(std::floor(mx.y - e));
  int z0 = int(std::floor(mn.z + e)), z1 = int(std::floor(mx.z - e));
  for (int y = y0; y <= y1; ++y)
    for (int z = z0; z <= z1; ++z)
      for (int x = x0; x <= x1; ++x)
        if (Solid(x, y, z)) return true;
  return false;
}

RayHit World::Raycast(const V3& o, const V3& d, float maxDist) const {
  RayHit r;
  int x = int(std::floor(o.x)), y = int(std::floor(o.y)), z = int(std::floor(o.z));
  if (Solid(x, y, z)) { r.hit = true; r.cell = {x, y, z}; r.dist = 0; return r; }
  const float inf = std::numeric_limits<float>::infinity();
  int sx = d.x > 0 ? 1 : (d.x < 0 ? -1 : 0);
  int sy = d.y > 0 ? 1 : (d.y < 0 ? -1 : 0);
  int sz = d.z > 0 ? 1 : (d.z < 0 ? -1 : 0);
  float tdx = sx ? std::fabs(1.0f / d.x) : inf;
  float tdy = sy ? std::fabs(1.0f / d.y) : inf;
  float tdz = sz ? std::fabs(1.0f / d.z) : inf;
  float tmx = sx ? ((sx > 0 ? (x + 1 - o.x) : (o.x - x)) * tdx) : inf;
  float tmy = sy ? ((sy > 0 ? (y + 1 - o.y) : (o.y - y)) * tdy) : inf;
  float tmz = sz ? ((sz > 0 ? (z + 1 - o.z) : (o.z - z)) * tdz) : inf;
  float t = 0;
  for (int i = 0; i < 512; ++i) {
    CellPos n{0, 0, 0};
    if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; n.x = -sx; }
    else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; n.y = -sy; }
    else { z += sz; t = tmz; tmz += tdz; n.z = -sz; }
    if (t > maxDist) break;
    if (Solid(x, y, z)) { r.hit = true; r.cell = {x, y, z}; r.normal = n; r.dist = t; return r; }
  }
  return r;
}

void World::CollectChanges(const World& base, std::vector<CellChange>& out) const {
  out.clear();
  for (size_t i = 0; i < cells_.size(); ++i) {
    if (cells_[i] == base.cells_[i]) continue;
    int x = int(i % kWorldSizeX), rest = int(i / kWorldSizeX);
    int z = rest % kWorldSizeZ, y = rest / kWorldSizeZ;
    out.push_back({{x + kWorldMinX, y + kWorldMinY, z + kWorldMinZ}, cells_[i]});
  }
}

void World::CollectBuilt(std::vector<CellPos>& out) const {
  out.clear();
  for (int y = kWorldMinY; y < kWorldMinY + kWorldSizeY; ++y)
    for (int z = kWorldMinZ; z < kWorldMinZ + kWorldSizeZ; ++z)
      for (int x = kWorldMinX; x < kWorldMinX + kWorldSizeX; ++x)
        if (IsBuiltBlock(cells_[Index(x, y, z)])) out.push_back({x, y, z});
}

} // namespace bf

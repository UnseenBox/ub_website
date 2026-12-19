// Procedural pixel-art block textures (no image files): every block kind gets a 16x16 tile, drawn into one
// 256x256 atlas. Each tile sits in a 32x32 cell with an 8 px wrapped border, so mipmapped sampling far away
// does not bleed the neighbouring tile in.
#pragma once
#include <cstdint>
#include "raylib.h"

namespace bf {

enum Tile : int {
  TileGrassTop = 0, TileGrassSide, TileDirt, TileStone, TileBedrock, TileSand, TileBark, TileWoodTop,
  TileLeaves, TileBuilt, TilePillar, TilePillarTop, TileCrateSide, TileCrateTop, TileMossStone,
  TileReinforced, TileAnchor, TileAirbag, TileCount
};

constexpr int kAtlasSize = 256;   // pixels
constexpr int kAtlasCell = 32;    // one tile + border
constexpr int kTilePx = 16;

Image GenBlockAtlas();
// Tile for a face of a cell. face: 0 +X, 1 -X, 2 +Y (top), 3 -Y (bottom), 4 +Z, 5 -Z.
int TileFor(uint8_t cell, int face);
// Atlas uv of the tile corner (u, v in 0..1 inside the tile).
inline void TileUV(int tile, float u, float v, float& ou, float& ov) {
  int cx = tile % (kAtlasSize / kAtlasCell), cy = tile / (kAtlasSize / kAtlasCell);
  const float px = 1.0f / kAtlasSize;
  ou = (cx * kAtlasCell + 8 + u * kTilePx) * px;
  ov = (cy * kAtlasCell + 8 + v * kTilePx) * px;
}
// Average color of a tile (particles, the place preview).
Color TileAverage(int tile);

}  // namespace bf

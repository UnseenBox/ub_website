#include "block_textures.h"
#include <algorithm>
#include <cmath>
#include "world.h"

namespace bf {
namespace {

unsigned H(int x, int y, int s) {
  unsigned h = unsigned(x) * 374761393u + unsigned(y) * 668265263u + unsigned(s) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return h ^ (h >> 16);
}
float R(int x, int y, int s) { return float(H(x, y, s) % 10000) / 10000.0f; }  // 0..1 per pixel

// Tileable value noise: lattice every `period` pixels, wrapped at 16.
float VNoise(int x, int y, int period, int s) {
  int x0 = (x / period) * period, y0 = (y / period) * period;
  float fx = float(x - x0) / period, fy = float(y - y0) / period;
  auto L = [&](int lx, int ly) { return R((lx % kTilePx) / period, (ly % kTilePx) / period, s); };
  float a = L(x0, y0), b = L(x0 + period, y0), c = L(x0, y0 + period), d = L(x0 + period, y0 + period);
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

Color C(int r, int g, int b) { return Color{(unsigned char)r, (unsigned char)g, (unsigned char)b, 255}; }
Color Pick(float n, const Color* pal, int count) {  // n 0..1 -> palette entry (dark to light)
  int i = int(n * count);
  if (i < 0) i = 0;
  if (i >= count) i = count - 1;
  return pal[i];
}

using TilePx = Color[kTilePx][kTilePx];  // [y][x]

void Dirt(TilePx t, int seed) {
  const Color pal[4] = {C(98, 68, 46), C(116, 82, 55), C(132, 94, 63), C(148, 108, 72)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      float n = 0.55f * VNoise(x, y, 4, seed) + 0.45f * R(x, y, seed + 1);
      t[y][x] = Pick(n, pal, 4);
      if (R(x, y, seed + 2) > 0.965f) t[y][x] = C(168, 150, 128);  // pebble
      if (R(x, y, seed + 3) > 0.97f) t[y][x] = C(80, 54, 36);       // dark speck
    }
}

void GrassTop(TilePx t) {
  const Color pal[4] = {C(70, 140, 50), C(88, 162, 60), C(104, 180, 68), C(126, 198, 82)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      float n = 0.5f * VNoise(x, y, 4, 11) + 0.5f * R(x, y, 12);
      t[y][x] = Pick(n, pal, 4);
    }
  // a few tiny flowers
  const int fl[3][2] = {{3, 4}, {11, 10}, {6, 13}};
  t[fl[0][1]][fl[0][0]] = C(250, 226, 110);
  t[fl[1][1]][fl[1][0]] = C(255, 255, 240);
  t[fl[2][1]][fl[2][0]] = C(240, 150, 190);
}

void GrassSide(TilePx t) {
  Dirt(t, 21);
  const Color g[3] = {C(76, 148, 54), C(96, 170, 64), C(116, 188, 74)};
  for (int x = 0; x < kTilePx; ++x) {
    int d = 3 + (R(x, 0, 23) > 0.45f ? 1 : 0) + (R(x, 0, 24) > 0.8f ? 1 : 0);
    for (int y = 0; y < d; ++y) t[y][x] = Pick(R(x, y, 25), g, 3);
    t[d][x] = C(62, 122, 44);  // darker lip under the grass
  }
}

void Stone(TilePx t, int seed) {
  const Color pal[4] = {C(108, 110, 120), C(122, 124, 134), C(136, 138, 148), C(152, 154, 164)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      float n = 0.65f * VNoise(x, y, 4, seed) + 0.35f * R(x, y, seed + 1);
      Color c = Pick(n, pal, 4);
      if (std::fabs(VNoise(x, y, 8, seed + 2) - 0.5f) < 0.035f) c = C(88, 90, 100);  // cracks
      t[y][x] = c;
    }
}

void MossStone(TilePx t) {
  Stone(t, 41);
  const Color m[3] = {C(78, 132, 60), C(94, 150, 66), C(112, 166, 76)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x)
      if (VNoise(x, y, 4, 44) > 0.55f) t[y][x] = Pick(R(x, y, 45), m, 3);
}

void Bedrock(TilePx t) {
  const Color pal[4] = {C(26, 24, 32), C(40, 38, 48), C(56, 54, 66), C(76, 74, 88)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      float n = 0.7f * VNoise(x, y, 4, 51) + 0.3f * R(x, y, 52);
      t[y][x] = Pick(n * n * 1.2f, pal, 4);
      if (R(x, y, 53) > 0.975f) t[y][x] = C(110, 96, 150);  // faint violet glints
    }
}

void Sand(TilePx t) {
  const Color pal[4] = {C(210, 186, 130), C(222, 200, 144), C(232, 212, 158), C(242, 226, 176)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      float n = 0.4f * VNoise(x, y, 8, 61) + 0.6f * R(x, y, 62);
      t[y][x] = Pick(n, pal, 4);
      if (R(x, y, 63) > 0.96f) t[y][x] = C(190, 164, 112);
    }
}

void Bark(TilePx t) {
  const Color pal[3] = {C(78, 54, 34), C(98, 70, 44), C(118, 86, 54)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      float n = 0.6f * R(x, 0, 71) + 0.4f * VNoise(x, y, 8, 72);
      if (x % 4 == 0) n *= 0.5f;  // furrows
      t[y][x] = Pick(n, pal, 3);
    }
}

void WoodTop(TilePx t) {
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      float dx = x - 7.5f, dy = y - 7.5f;
      float d = std::sqrt(dx * dx + dy * dy) + 0.8f * VNoise(x, y, 4, 81);
      if (d > 7.0f) t[y][x] = C(92, 64, 40);
      else t[y][x] = (int(d * 0.9f) % 2) ? C(176, 136, 88) : C(150, 112, 70);
    }
}

void Leaves(TilePx t) {
  const Color pal[4] = {C(40, 98, 44), C(56, 124, 52), C(72, 146, 60), C(92, 166, 72)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      float n = 0.5f * VNoise(x, y, 4, 91) + 0.5f * R(x, y, 92);
      t[y][x] = Pick(n, pal, 4);
      if (R(x, y, 93) > 0.93f) t[y][x] = C(28, 70, 34);  // shadowy gaps
    }
}

// Player-built block: bright planks in a darker frame, so built walls read as "made by a player".
void Built(TilePx t) {
  const Color pal[3] = {C(206, 146, 82), C(222, 164, 96), C(236, 182, 112)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      int row = y / 4;
      float n = 0.5f * R(row, 0, 101) + 0.3f * VNoise(x, y, 8, 102 + row) + 0.2f * R(x, y, 103);
      Color c = Pick(n, pal, 3);
      if (y % 4 == 3) c = C(150, 98, 52);  // gap between planks
      t[y][x] = c;
    }
  for (int i = 0; i < kTilePx; ++i) {
    t[0][i] = t[15][i] = t[i][0] = t[i][15] = C(132, 84, 42);
    t[1][i] = C(244, 198, 130);  // top bevel highlight
  }
  for (int row = 0; row < 4; ++row) t[row * 4 + 1][2] = t[row * 4 + 1][13] = C(96, 70, 52);  // nails
}

// Reinforced block: cut grey stone with chunky yellow steel corner caps and rivets.
void Reinforced(TilePx t) {
  Stone(t, 211);
  for (int i = 0; i < kTilePx; ++i) t[0][i] = t[15][i] = t[i][0] = t[i][15] = C(70, 72, 82);  // dark frame
  for (int i = 1; i < 15; ++i) { t[7][i] = C(96, 98, 108); }                                   // a seam
  const int cs[4][2] = {{0, 0}, {11, 0}, {0, 11}, {11, 11}};
  for (const auto& c : cs)
    for (int y = 0; y < 5; ++y)
      for (int x = 0; x < 5; ++x) {
        bool edge = x == 0 || y == 0 || x == 4 || y == 4;
        t[c[1] + y][c[0] + x] = edge ? C(170, 118, 20) : ((x + y) % 3 == 0 ? C(255, 214, 80) : C(242, 182, 40));
      }
  t[2][2] = t[2][13] = t[13][2] = t[13][13] = C(120, 84, 20);  // rivets
}

// Anchor block: grey stone with a glowing cyan anchor in the middle.
void Anchor(TilePx t) {
  Stone(t, 223);
  for (int i = 0; i < kTilePx; ++i) t[0][i] = t[15][i] = t[i][0] = t[i][15] = C(70, 72, 82);
  const Color cy = C(70, 230, 250), cd = C(30, 150, 180);
  for (int y = 3; y <= 12; ++y) t[y][7] = t[y][8] = cy;                        // shaft
  t[2][6] = t[2][7] = t[2][8] = t[2][9] = cd; t[3][6] = t[3][9] = cd;        // ring
  for (int x = 5; x <= 10; ++x) t[5][x] = cy;                                  // stock
  for (int x = 4; x <= 11; ++x) t[12][x] = cy;                                 // arms
  t[11][4] = t[10][4] = t[11][11] = t[10][11] = cy;                            // flukes
  t[9][3] = t[9][12] = cd;
}

// Airbag cushion: bright yellow quilted fabric.
void Airbag(TilePx t) {
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      Color c = ((x + y) % 2 == 0) ? C(255, 206, 58) : C(250, 196, 44);
      if (x % 8 == 0 || y % 8 == 0) c = C(214, 150, 20);           // seams
      if ((x % 8 == 3 || x % 8 == 4) && (y % 8 == 3 || y % 8 == 4)) c = C(255, 236, 150);  // puffy highlight
      t[y][x] = c;
    }
}

// Spawn pillar: dark slate bricks.
void Pillar(TilePx t) {
  const Color pal[3] = {C(78, 72, 98), C(92, 86, 114), C(106, 100, 130)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      int row = y / 4, off = (row % 2) * 4;
      int brick = (x + off) / 8;
      bool mortar = (y % 4 == 3) || ((x + off) % 8 == 7);
      if (mortar) { t[y][x] = C(46, 42, 60); continue; }
      float n = 0.6f * R(brick, row, 111) + 0.4f * R(x, y, 112);
      t[y][x] = Pick(n, pal, 3);
      if (y % 4 == 0) t[y][x] = C(120, 114, 146);  // lit brick top edge
    }
}

// Pillar cap: polished gold plate with a bevel and an engraved diamond.
void PillarTop(TilePx t) {
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      float n = R(x, y, 121) * 0.12f;
      Color c = C(int(232 - 30 * n), int(184 - 30 * n), 62);
      int e = std::min(std::min(x, y), std::min(15 - x, 15 - y));
      if (e == 0) c = C(150, 104, 28);
      else if (e == 1) c = (y == 1 || x == 1) ? C(255, 226, 128) : C(196, 146, 40);  // bevel: lit top-left
      int dd = std::abs(x - 7) + std::abs(y - 7);
      if (dd == 4 || dd == 5) c = C(200, 150, 40);
      if (dd <= 1) c = C(255, 240, 170);
      t[y][x] = c;
    }
}

void CrateFrame(TilePx t) {
  for (int i = 0; i < kTilePx; ++i)
    for (int k = 0; k < 2; ++k) t[k][i] = t[15 - k][i] = t[i][k] = t[i][15 - k] = C(92, 58, 28);
  const int corners[4][2] = {{0, 0}, {13, 0}, {0, 13}, {13, 13}};  // iron corner plates with a rivet
  for (const auto& c : corners)
    for (int y = 0; y < 3; ++y)
      for (int x = 0; x < 3; ++x) t[c[1] + y][c[0] + x] = (x == 1 && y == 1) ? C(210, 214, 222) : C(118, 122, 134);
}

void CrateSide(TilePx t) {
  const Color pal[3] = {C(176, 116, 52), C(192, 130, 60), C(208, 146, 70)};
  for (int y = 0; y < kTilePx; ++y)
    for (int x = 0; x < kTilePx; ++x) {
      int plank = x / 4;
      float n = 0.6f * R(plank, 0, 131) + 0.4f * R(x, y, 132);
      t[y][x] = (x % 4 == 3) ? C(130, 84, 36) : Pick(n, pal, 3);
    }
  CrateFrame(t);
  for (int y = 6; y < 10; ++y)  // gold latch
    for (int x = 6; x < 10; ++x) t[y][x] = (y == 6 || x == 6) ? C(255, 232, 140) : C(232, 186, 60);
}

void CrateTop(TilePx t) {
  CrateSide(t);
  for (int i = 2; i < 14; ++i) {  // cross braces
    t[i][i] = t[i][15 - i] = C(110, 70, 32);
    if (i + 1 < 14) t[i][i + 1] = t[i][14 - i] = C(150, 98, 44);
  }
}

}  // namespace

Image GenBlockAtlas() {
  Image img = GenImageColor(kAtlasSize, kAtlasSize, MAGENTA);
  static TilePx t;
  for (int tile = 0; tile < TileCount; ++tile) {
    switch (tile) {
      case TileGrassTop: GrassTop(t); break;
      case TileGrassSide: GrassSide(t); break;
      case TileDirt: Dirt(t, 1); break;
      case TileStone: Stone(t, 31); break;
      case TileBedrock: Bedrock(t); break;
      case TileSand: Sand(t); break;
      case TileBark: Bark(t); break;
      case TileWoodTop: WoodTop(t); break;
      case TileLeaves: Leaves(t); break;
      case TileBuilt: Built(t); break;
      case TilePillar: Pillar(t); break;
      case TilePillarTop: PillarTop(t); break;
      case TileCrateSide: CrateSide(t); break;
      case TileCrateTop: CrateTop(t); break;
      case TileMossStone: MossStone(t); break;
      case TileReinforced: Reinforced(t); break;
      case TileAnchor: Anchor(t); break;
      case TileAirbag: Airbag(t); break;
      default: break;
    }
    int cx = (tile % (kAtlasSize / kAtlasCell)) * kAtlasCell, cy = (tile / (kAtlasSize / kAtlasCell)) * kAtlasCell;
    for (int y = 0; y < kAtlasCell; ++y)  // the tile repeated (wrapped) over the whole 32x32 cell
      for (int x = 0; x < kAtlasCell; ++x)
        ImageDrawPixel(&img, cx + x, cy + y, t[(y + 8) % kTilePx][(x + 8) % kTilePx]);
  }
  return img;
}

int TileFor(uint8_t cell, int face) {
  const bool top = face == 2, bottom = face == 3;
  switch (cell) {
    case CellGrass: return top ? TileGrassTop : (bottom ? TileDirt : TileGrassSide);
    case CellDirt: return TileDirt;
    case CellStone: return top ? TileMossStone : TileStone;
    case CellBedrock: return TileBedrock;
    case CellSand: return TileSand;
    case CellWood: return (top || bottom) ? TileWoodTop : TileBark;
    case CellLeaves: return TileLeaves;
    case CellBuilt: return TileBuilt;
    case CellReinforced: return TileReinforced;
    case CellAnchor: return TileAnchor;
    case CellAirbag: return TileAirbag;
    case CellPillar: return TilePillar;
    case CellPillarTop: return TilePillarTop;
    case CellCrate: return (top || bottom) ? TileCrateTop : TileCrateSide;
    default: return TileStone;
  }
}

Color TileAverage(int tile) {
  static Color cache[TileCount];
  static bool done = false;
  if (!done) {
    Image img = GenBlockAtlas();
    Color* px = LoadImageColors(img);
    for (int k = 0; k < TileCount; ++k) {
      int cx = (k % (kAtlasSize / kAtlasCell)) * kAtlasCell + 8, cy = (k / (kAtlasSize / kAtlasCell)) * kAtlasCell + 8;
      int r = 0, g = 0, b = 0;
      for (int y = 0; y < kTilePx; ++y)
        for (int x = 0; x < kTilePx; ++x) {
          Color c = px[(cy + y) * kAtlasSize + cx + x];
          r += c.r; g += c.g; b += c.b;
        }
      const int n = kTilePx * kTilePx;
      cache[k] = Color{(unsigned char)(r / n), (unsigned char)(g / n), (unsigned char)(b / n), 255};
    }
    UnloadImageColors(px);
    UnloadImage(img);
    done = true;
  }
  return (tile >= 0 && tile < TileCount) ? cache[tile] : GRAY;
}

}  // namespace bf

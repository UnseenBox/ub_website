#include "world_mesh.h"
#include <algorithm>
#include <cmath>
#include <cstring>
#include "raymath.h"
#include "rlgl.h"
#include "world/block_textures.h"

namespace bf {

namespace {
// Face corner offsets, counter-clockwise seen from outside (OpenGL front faces).
const int kFace[6][4][3] = {
    {{1, 0, 0}, {1, 1, 0}, {1, 1, 1}, {1, 0, 1}},  // +X
    {{0, 0, 1}, {0, 1, 1}, {0, 1, 0}, {0, 0, 0}},  // -X
    {{0, 1, 0}, {0, 1, 1}, {1, 1, 1}, {1, 1, 0}},  // +Y
    {{0, 0, 1}, {0, 0, 0}, {1, 0, 0}, {1, 0, 1}},  // -Y
    {{1, 0, 1}, {1, 1, 1}, {0, 1, 1}, {0, 0, 1}},  // +Z
    {{0, 0, 0}, {0, 1, 0}, {1, 1, 0}, {1, 0, 0}},  // -Z
};
const int kNormal[6][3] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};
// Baked light per face: warm sun from above / +X, cool sky light in the shadows.
const float kLight[6][3] = {{0.86f, 0.83f, 0.78f}, {0.68f, 0.71f, 0.82f}, {1.00f, 0.98f, 0.92f},
                            {0.48f, 0.50f, 0.62f}, {0.92f, 0.89f, 0.84f}, {0.62f, 0.65f, 0.78f}};
const float kUV[4][2] = {{0, 1}, {0, 0}, {1, 0}, {1, 1}};

unsigned Hash(int x, int y, int z) {
  unsigned h = unsigned(x) * 73856093u ^ unsigned(y) * 19349663u ^ unsigned(z) * 83492791u;
  return (h ^ (h >> 13)) * 0x5bd1e995u;
}

const char* kVS = R"(#version 100
attribute vec3 vertexPosition;
attribute vec2 vertexTexCoord;
attribute vec4 vertexColor;
uniform mat4 mvp;
uniform vec3 camPos;
varying vec2 fragTexCoord;
varying vec4 fragColor;
varying float fragDist;
varying float fragY;
void main() {
  fragTexCoord = vertexTexCoord;
  fragColor = vertexColor;
  fragDist = distance(vertexPosition, camPos);
  fragY = vertexPosition.y;
  gl_Position = mvp * vec4(vertexPosition, 1.0);
}
)";

const char* kFS = R"(#version 100
precision mediump float;
varying vec2 fragTexCoord;
varying vec4 fragColor;
varying float fragDist;
varying float fragY;
uniform sampler2D texture0;
uniform vec4 colDiffuse;
uniform vec3 fogColor;
uniform vec2 fogRange;
uniform float gasY;
void main() {
  vec3 c = texture2D(texture0, fragTexCoord).rgb * fragColor.rgb * colDiffuse.rgb;
  if (fragY < gasY) {  // under the toxic gas: sickly green
    float k = clamp((gasY - fragY) * 0.2, 0.0, 1.0);
    c = mix(c, c * vec3(0.55, 1.0, 0.45) + vec3(0.03, 0.10, 0.0), 0.45 + 0.3 * k);
  }
  float f = clamp((fragDist - fogRange.x) / (fogRange.y - fogRange.x), 0.0, 1.0);
  f = f * f * (3.0 - 2.0 * f);
  gl_FragColor = vec4(mix(c, fogColor, f), 1.0);
}
)";

// --- decorative scenery (render only, not part of the game world) ---

// Depth of the rocky cone under the island at column (x, z): deep in the middle, a few stalactites.
int UnderDepth(int x, int z) {
  float r = std::sqrt((x + 0.5f) * (x + 0.5f) + (z + 0.5f) * (z + 0.5f));
  float d = (37.0f - r) * 0.55f + float(Hash(x / 3, 7, z / 3) % 100) / 100.0f * 3.0f;
  if (Hash(x, 3, z) % 29 == 0) d += 5.0f;
  return std::clamp(int(d), 1, 24);
}

struct FarIsland { int x, y, z, r; };
const FarIsland kFar[] = {{118, 22, -30, 8},  {70, 38, 112, 6},   {-40, 12, 128, 9}, {-120, 30, 52, 7},
                          {-112, 8, -70, 8},  {-30, 44, -126, 5}, {64, 16, -112, 7}, {150, 46, 60, 5},
                          {-160, 40, -10, 6}, {20, 4, 165, 6}};

uint8_t FarCell(const FarIsland& f, int x, int y, int z) {
  int dx = x - f.x, dz = z - f.z;
  // a small tree on every island
  if (dx == 1 && dz == 0 && y >= f.y && y < f.y + 4) return CellWood;
  if (std::abs(dx - 1) <= 1 && std::abs(dz) <= 1 && y >= f.y + 2 && y <= f.y + 3 && !(dx == 1 && dz == 0)) return CellLeaves;
  if (dx == 1 && dz == 0 && y == f.y + 4) return CellLeaves;
  float d = std::sqrt(float(dx * dx + dz * dz));
  if (d > f.r) return CellAir;
  int depth = 1 + int((f.r - d) * 1.4f) + int(Hash(x, 1, z) % 3);
  if (y == f.y - 1) return d > f.r - 1.2f ? CellSand : CellGrass;
  if (y < f.y - 1 && y >= f.y - 3) return CellDirt;
  if (y < f.y - 3 && y >= f.y - 1 - depth) return CellStone;
  return CellAir;
}
}  // namespace

Color CellColor(uint8_t c, int x, int y, int z) {
  Color base = TileAverage(TileFor(c, 2));
  float j = 1.0f + float(Hash(x, y, z) % 1000) / 1000.0f * 0.08f - 0.04f;
  auto f = [&](unsigned char v) { float k = v * j; return (unsigned char)(k > 255 ? 255 : k); };
  return {f(base.r), f(base.g), f(base.b), 255};
}

void WorldMesh::Init() {
  nx_ = (kWorldSizeX + kChunk - 1) / kChunk;
  ny_ = (kWorldSizeY + kChunk - 1) / kChunk;
  nz_ = (kWorldSizeZ + kChunk - 1) / kChunk;
  chunks_.assign(size_t(nx_ * ny_ * nz_), Chunk{});
  Image img = GenBlockAtlas();
  tex_ = LoadTextureFromImage(img);
  UnloadImage(img);
  GenTextureMipmaps(&tex_);
  // crisp pixels up close, smooth (no shimmer) far away
  rlTextureParameters(tex_.id, RL_TEXTURE_MAG_FILTER, RL_TEXTURE_FILTER_NEAREST);
  rlTextureParameters(tex_.id, RL_TEXTURE_MIN_FILTER, tex_.mipmaps > 1 ? RL_TEXTURE_FILTER_MIP_LINEAR : RL_TEXTURE_FILTER_LINEAR);
  shader_ = LoadShaderFromMemory(kVS, kFS);
  locCam_ = GetShaderLocation(shader_, "camPos");
  locFog_ = GetShaderLocation(shader_, "fogColor");
  locFogRange_ = GetShaderLocation(shader_, "fogRange");
  locGas_ = GetShaderLocation(shader_, "gasY");
  material_ = LoadMaterialDefault();
  if (IsShaderValid(shader_)) material_.shader = shader_;
  material_.maps[MATERIAL_MAP_DIFFUSE].texture = tex_;
}

void WorldMesh::Shutdown() {
  for (auto& c : chunks_)
    if (c.hasMesh) UnloadMesh(c.mesh);
  for (auto& m : scenery_) UnloadMesh(m);
  chunks_.clear();
  scenery_.clear();
  UnloadTexture(tex_);
  if (IsShaderValid(shader_)) UnloadShader(shader_);
}

void WorldMesh::MarkAllDirty() {
  for (auto& c : chunks_) c.dirty = true;
}

void WorldMesh::MarkCellDirty(int x, int y, int z) {
  // mark the chunk and any neighbour chunk sharing a face with this cell
  for (int d = 0; d < 7; ++d) {
    int ox = x, oy = y, oz = z;
    if (d > 0) { ox += kNormal[d - 1][0]; oy += kNormal[d - 1][1]; oz += kNormal[d - 1][2]; }
    int lx = ox - kWorldMinX, ly = oy - kWorldMinY, lz = oz - kWorldMinZ;
    if (lx < 0 || ly < 0 || lz < 0) continue;
    int cx = lx / kChunk, cy = ly / kChunk, cz = lz / kChunk;
    if (cx >= nx_ || cy >= ny_ || cz >= nz_) continue;
    chunks_[size_t(Idx(cx, cy, cz))].dirty = true;
  }
}

void WorldMesh::Update(const World& w, int maxRebuilds) {
  int n = 0;
  for (int cy = 0; cy < ny_; ++cy)
    for (int cz = 0; cz < nz_; ++cz)
      for (int cx = 0; cx < nx_; ++cx) {
        Chunk& c = chunks_[size_t(Idx(cx, cy, cz))];
        if (!c.dirty) continue;
        if (n++ >= maxRebuilds) return;
        Build(w, cx, cy, cz);
      }
}

void WorldMesh::Emit(const CellFn& cell, int x0, int x1, int y0, int y1, int z0, int z1) {
  for (int y = y0; y < y1; ++y)
    for (int z = z0; z < z1; ++z)
      for (int x = x0; x < x1; ++x) {
        uint8_t c = cell(x, y, z);
        if (c == CellAir) continue;
        float jitter = 1.0f + float(Hash(x, y, z) % 1000) / 1000.0f * 0.06f - 0.03f;  // subtle per-block variation
        for (int f = 0; f < 6; ++f) {
          const int* n = kNormal[f];
          if (cell(x + n[0], y + n[1], z + n[2]) != CellAir) continue;  // hidden face
          if (verts_.size() / 3 + 4 > 65535) return;                    // 16-bit index limit (WebGL1)
          int tile = TileFor(c, f);
          unsigned short base = (unsigned short)(verts_.size() / 3);
          for (int v = 0; v < 4; ++v) {
            const int* o = kFace[f][v];
            int vx = x + o[0], vy = y + o[1], vz = z + o[2];
            // ambient occlusion: count solid cells around this vertex in the layer in front of the face
            int solid = 0;
            for (int a = 0; a < 2; ++a)
              for (int b = 0; b < 2; ++b) {
                int sx, sy, sz;
                if (n[0] != 0) { sx = n[0] > 0 ? x + 1 : x - 1; sy = vy - a; sz = vz - b; }
                else if (n[1] != 0) { sy = n[1] > 0 ? y + 1 : y - 1; sx = vx - a; sz = vz - b; }
                else { sz = n[2] > 0 ? z + 1 : z - 1; sx = vx - a; sy = vy - b; }
                solid += cell(sx, sy, sz) != CellAir ? 1 : 0;
              }
            float k = jitter * (1.0f - 0.16f * float(solid));
            float u, tv;
            TileUV(tile, kUV[v][0], kUV[v][1], u, tv);
            verts_.push_back(float(vx)); verts_.push_back(float(vy)); verts_.push_back(float(vz));
            uvs_.push_back(u); uvs_.push_back(tv);
            for (int ch = 0; ch < 3; ++ch) cols_.push_back((unsigned char)std::min(255.0f, 255.0f * kLight[f][ch] * k));
            cols_.push_back(255);
          }
          const unsigned short tri[6] = {0, 1, 2, 0, 2, 3};
          for (unsigned short t : tri) idx_.push_back((unsigned short)(base + t));
        }
      }
}

bool WorldMesh::Flush(Mesh& out) {
  if (verts_.empty()) return false;
  Mesh m{};
  m.vertexCount = int(verts_.size() / 3);
  m.triangleCount = int(idx_.size() / 3);
  m.vertices = (float*)MemAlloc((unsigned)(verts_.size() * sizeof(float)));
  m.texcoords = (float*)MemAlloc((unsigned)(uvs_.size() * sizeof(float)));
  m.colors = (unsigned char*)MemAlloc((unsigned)cols_.size());
  m.indices = (unsigned short*)MemAlloc((unsigned)(idx_.size() * sizeof(unsigned short)));
  std::memcpy(m.vertices, verts_.data(), verts_.size() * sizeof(float));
  std::memcpy(m.texcoords, uvs_.data(), uvs_.size() * sizeof(float));
  std::memcpy(m.colors, cols_.data(), cols_.size());
  std::memcpy(m.indices, idx_.data(), idx_.size() * sizeof(unsigned short));
  UploadMesh(&m, false);
  out = m;
  return true;
}

void WorldMesh::Build(const World& w, int cx, int cy, int cz) {
  Chunk& ch = chunks_[size_t(Idx(cx, cy, cz))];
  ch.dirty = false;
  if (ch.hasMesh) { UnloadMesh(ch.mesh); ch.mesh = Mesh{}; ch.hasMesh = false; }
  verts_.clear(); uvs_.clear(); cols_.clear(); idx_.clear();
  const int x0 = kWorldMinX + cx * kChunk, y0 = kWorldMinY + cy * kChunk, z0 = kWorldMinZ + cz * kChunk;
  // below the world the decorative underside continues the island (bedrock never changes, so the faces
  // between them stay hidden)
  CellFn cell = [&w](int x, int y, int z) -> uint8_t {
    if (y < kWorldMinY) return w.Get(x, kWorldMinY, z) == CellBedrock ? CellStone : CellAir;
    return w.Get(x, y, z);
  };
  Emit(cell, x0, x0 + kChunk, y0, y0 + kChunk, z0, z0 + kChunk);
  ch.hasMesh = Flush(ch.mesh);
}

void WorldMesh::BuildScenery(const World& w) {
  for (auto& m : scenery_) UnloadMesh(m);
  scenery_.clear();
  // rocky cone under the island, in 16x16 columns
  CellFn under = [&w](int x, int y, int z) -> uint8_t {
    if (y >= kWorldMinY) return w.Get(x, y, z);
    uint8_t floor = w.Get(x, kWorldMinY, z);
    if (floor != CellBedrock && floor != CellPillar) return CellAir;
    int d = UnderDepth(x, z);
    if (y < kWorldMinY - d) return CellAir;
    return y >= kWorldMinY - 2 ? CellDirt : CellStone;
  };
  for (int cz = kWorldMinZ; cz < kWorldMinZ + kWorldSizeZ; cz += kChunk)
    for (int cx = kWorldMinX; cx < kWorldMinX + kWorldSizeX; cx += kChunk) {
      verts_.clear(); uvs_.clear(); cols_.clear(); idx_.clear();
      Emit(under, cx, cx + kChunk, kWorldMinY - 26, kWorldMinY, cz, cz + kChunk);
      Mesh m;
      if (Flush(m)) scenery_.push_back(m);
    }
  // small floating islands far out in the sky
  for (const auto& f : kFar) {
    verts_.clear(); uvs_.clear(); cols_.clear(); idx_.clear();
    CellFn cell = [&f](int x, int y, int z) { return FarCell(f, x, y, z); };
    Emit(cell, f.x - f.r - 2, f.x + f.r + 3, f.y - 4 - 2 * f.r, f.y + 6, f.z - f.r - 2, f.z + f.r + 3);
    Mesh m;
    if (Flush(m)) scenery_.push_back(m);
  }
}

void WorldMesh::Draw(const SceneLook& look) const {
  if (IsShaderValid(shader_)) {
    float cam[3] = {look.camPos.x, look.camPos.y, look.camPos.z};
    float fog[3] = {look.fog.r / 255.0f, look.fog.g / 255.0f, look.fog.b / 255.0f};
    float range[2] = {look.fogNear, look.fogFar};
    SetShaderValue(shader_, locCam_, cam, SHADER_UNIFORM_VEC3);
    SetShaderValue(shader_, locFog_, fog, SHADER_UNIFORM_VEC3);
    SetShaderValue(shader_, locFogRange_, range, SHADER_UNIFORM_VEC2);
    SetShaderValue(shader_, locGas_, &look.gasY, SHADER_UNIFORM_FLOAT);
  }
  drawn_ = 0;
  for (const auto& c : chunks_)
    if (c.hasMesh) {
      DrawMesh(c.mesh, material_, MatrixIdentity());
      ++drawn_;
    }
  for (const auto& m : scenery_) DrawMesh(m, material_, MatrixIdentity());
}

}  // namespace bf

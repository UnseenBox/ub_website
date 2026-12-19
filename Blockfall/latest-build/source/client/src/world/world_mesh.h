// Chunked mesh renderer for the voxel world: hidden faces are culled, each chunk is one draw call,
// and only chunks touched by a block change are rebuilt. Blocks use the procedural pixel atlas
// (block_textures.h) and one shader with distance fog and a green tint below the toxic gas.
// Also builds the decorative scenery that is not part of the game world: the rocky underside of the
// island (below y 0) and small floating islands far away.
#pragma once
#include <functional>
#include <vector>
#include "raylib.h"
#include "world.h"

namespace bf {

struct SceneLook {        // per-frame shader inputs
  Vector3 camPos{0, 0, 0};
  Color fog{0, 0, 0, 255};
  float fogNear = 60, fogFar = 170;
  float gasY = -1000;     // world y of the gas surface (-1000 = no gas)
};

class WorldMesh {
 public:
  static constexpr int kChunk = 16;
  void Init();                         // after InitWindow
  void Shutdown();
  void MarkAllDirty();
  void MarkCellDirty(int x, int y, int z);
  void Update(const World& w, int maxRebuilds);  // rebuild up to maxRebuilds dirty chunks
  void BuildScenery(const World& w);   // once, from the freshly generated arena
  void Draw(const SceneLook& look) const;
  int ChunksDrawn() const { return drawn_; }

 private:
  struct Chunk {
    Mesh mesh{};
    bool hasMesh = false;
    bool dirty = true;
  };
  using CellFn = std::function<uint8_t(int, int, int)>;
  int Idx(int cx, int cy, int cz) const { return (cy * nz_ + cz) * nx_ + cx; }
  void Build(const World& w, int cx, int cy, int cz);
  // Emit the visible faces of every solid cell of `cell` inside the box [x0,x1) x [y0,y1) x [z0,z1)
  // into the scratch buffers; neighbours are looked up through `cell` as well.
  void Emit(const CellFn& cell, int x0, int x1, int y0, int y1, int z0, int z1);
  bool Flush(Mesh& out);               // scratch buffers -> uploaded mesh (false when empty)

  int nx_ = 0, ny_ = 0, nz_ = 0;
  std::vector<Chunk> chunks_;
  std::vector<Mesh> scenery_;
  Material material_{};
  Texture2D tex_{};
  Shader shader_{};
  int locCam_ = -1, locFog_ = -1, locFogRange_ = -1, locGas_ = -1;
  mutable int drawn_ = 0;
  // scratch buffers reused between rebuilds
  std::vector<float> verts_, uvs_;
  std::vector<unsigned char> cols_;
  std::vector<unsigned short> idx_;
};

Color CellColor(uint8_t cell, int x, int y, int z);

}  // namespace bf

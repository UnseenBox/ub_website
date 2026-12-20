// Structural support for player-built blocks. Pure logic, no networking.
#include "structure.h"

#include <cstdint>
#include <unordered_set>
#include <vector>

namespace bf {

std::vector<LooseGroup> FindLooseGroups(const World& w, const std::vector<CellPos>& changed, int maxVisit) {
  std::vector<LooseGroup> groups;

  auto Key = [](int x, int y, int z) -> int64_t {
    return (static_cast<int64_t>(x) + 1000) * 4000000 + (static_cast<int64_t>(y) + 1000) * 2000 + (z + 1000);
  };

  static const int kDx[6] = {1, -1, 0, 0, 0, 0};
  static const int kDy[6] = {0, 0, 1, -1, 0, 0};
  static const int kDz[6] = {0, 0, 0, 0, 1, -1};

  std::unordered_set<int64_t> visited;

  for (const CellPos& changedCell : changed) {
    for (int d = 0; d < 6; ++d) {
      int sx = changedCell.x + kDx[d];
      int sy = changedCell.y + kDy[d];
      int sz = changedCell.z + kDz[d];
      if (!IsBuiltBlock(w.Get(sx, sy, sz))) continue;
      int64_t seedKey = Key(sx, sy, sz);
      if (visited.find(seedKey) != visited.end()) continue;

      bool supported = false;
      int fillCount = 0;
      LooseGroup group;
      std::vector<CellPos> stack;
      stack.push_back({sx, sy, sz});
      visited.insert(seedKey);

      while (!stack.empty()) {
        CellPos cell = stack.back();
        stack.pop_back();
        ++fillCount;

        uint8_t value = w.Get(cell.x, cell.y, cell.z);
        group.cells.push_back({cell, value});
        if (value == CellAnchor) ++group.anchors;

        if (fillCount >= maxVisit) {
          // Too big to check cheaply: treat everything as supported. Returning nothing at all (not only this
          // fill) is the safe choice, because cells this fill did not reach are marked visited and a later fill
          // could otherwise miss their support. (Claude review fix)
          return {};
        }

        for (int e = 0; e < 6; ++e) {
          int nx = cell.x + kDx[e];
          int ny = cell.y + kDy[e];
          int nz = cell.z + kDz[e];
          uint8_t nv = w.Get(nx, ny, nz);
          if (IsBuiltBlock(nv)) {
            int64_t nkey = Key(nx, ny, nz);
            if (visited.find(nkey) == visited.end()) {
              visited.insert(nkey);
              stack.push_back({nx, ny, nz});
            }
          } else if (IsSolid(nv)) {
            supported = true;
          }
        }
      }  // keep filling after support is found: every cell of the component must be marked visited (review fix)

      if (!supported) groups.push_back(std::move(group));
    }
  }

  return groups;
}

}  // namespace bf

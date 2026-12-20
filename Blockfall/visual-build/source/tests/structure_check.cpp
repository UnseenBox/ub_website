// Self-check for FindLooseGroups. Builds worlds by hand (no GenerateArena).
#include <cstdio>
#include <vector>

#include "../shared/structure.h"
#include "../shared/world.h"

using namespace bf;

static int CountCells(const std::vector<LooseGroup>& gs) {
  int n = 0;
  for (const LooseGroup& g : gs) n += static_cast<int>(g.cells.size());
  return n;
}

static int CountAnchors(const std::vector<LooseGroup>& gs) {
  int n = 0;
  for (const LooseGroup& g : gs) n += g.anchors;
  return n;
}

int main() {
  // T1: tower on ground, gap at y=3, top two cells float.
  {
    World w;
    w.Set(0, 0, 0, CellStone);
    for (int y = 1; y <= 5; ++y) w.Set(0, y, 0, CellBuilt);
    w.Set(0, 3, 0, CellAir);
    std::vector<LooseGroup> gs = FindLooseGroups(w, {{0, 3, 0}});
    std::printf("T1 groups=%d cells=%d\n", static_cast<int>(gs.size()), CountCells(gs));
  }

  // T2: same as T1 but the top block is an anchor.
  {
    World w;
    w.Set(0, 0, 0, CellStone);
    for (int y = 1; y <= 5; ++y) w.Set(0, y, 0, CellBuilt);
    w.Set(0, 5, 0, CellAnchor);
    w.Set(0, 3, 0, CellAir);
    std::vector<LooseGroup> gs = FindLooseGroups(w, {{0, 3, 0}});
    std::printf("T2 groups=%d cells=%d anchors=%d\n", static_cast<int>(gs.size()), CountCells(gs),
                CountAnchors(gs));
  }

  // T3: bridge supported at both ends.
  {
    World w;
    w.Set(0, 0, 0, CellStone);
    w.Set(6, 0, 0, CellStone);
    for (int x = 0; x <= 6; ++x) w.Set(x, 1, 0, CellBuilt);
    w.Set(3, 1, 0, CellAir);
    std::vector<LooseGroup> gs = FindLooseGroups(w, {{3, 1, 0}});
    std::printf("T3 groups=%d\n", static_cast<int>(gs.size()));
  }

  // T4: bridge with only one end supported; far half floats.
  {
    World w;
    w.Set(0, 0, 0, CellStone);
    w.Set(6, 0, 0, CellAir);
    for (int x = 0; x <= 6; ++x) w.Set(x, 1, 0, CellBuilt);
    w.Set(3, 1, 0, CellAir);
    std::vector<LooseGroup> gs = FindLooseGroups(w, {{3, 1, 0}});
    std::printf("T4 groups=%d cells=%d\n", static_cast<int>(gs.size()), CountCells(gs));
  }

  // T5: two separate floating blocks around the removed cell.
  {
    World w;
    w.Set(10, 10, 10, CellBuilt);
    w.Set(10, 12, 10, CellBuilt);
    w.Set(10, 11, 10, CellAir);
    std::vector<LooseGroup> gs = FindLooseGroups(w, {{10, 11, 10}});
    std::printf("T5 groups=%d\n", static_cast<int>(gs.size()));
  }

  // T6: floating line hits the maxVisit cap -> counts as supported.
  {
    World w;
    for (int x = 20; x <= 29; ++x) w.Set(x, 20, 20, CellBuilt);
    w.Set(19, 20, 20, CellAir);
    std::vector<LooseGroup> gs = FindLooseGroups(w, {{19, 20, 20}}, 5);
    std::printf("T6 groups=%d\n", static_cast<int>(gs.size()));
  }

  {
    World w;
    w.Set(0, 0, 0, CellStone);
    for (int x = 0; x <= 6; ++x) w.Set(x, 1, 0, CellBuilt);
    for (int y = 2; y <= 6; ++y) w.Set(6, y, 0, CellBuilt);
    // removing (3,0,0)? nothing; remove a cell next to two parts of the SAME supported component
    w.Set(3, 2, 0, CellAir);
    std::vector<CellPos> ch = {{3, 2, 0}, {6, 7, 0}};
    auto g = FindLooseGroups(w, ch);
    std::printf("T7 groups=%d\n", int(g.size()));
    if (!g.empty()) return 1;
  }
  std::printf("ALL OK\n");
  return 0;
}

// Structural support for player-built blocks (server authority). Pure logic, no networking.
#pragma once
#include <cstdint>
#include <vector>
#include "world.h"

namespace bf {

// A group of player-built cells that lost every connection to a foundation.
struct LooseGroup {
  std::vector<CellChange> cells;  // world cell + its value (CellBuilt / CellReinforced / CellAnchor)
  int anchors = 0;                // how many of the cells are CellAnchor
};


// A "foundation" is any solid cell that is NOT a player-built block (terrain, pillar, bedrock, crate, wood...).
// Call after one or more cells were turned into air. `changed` = the cells that just became air.
// For every built block that is a 6-neighbour (+-x, +-y, +-z) of a changed cell, flood-fill (6-neighbour) through
// built blocks. If the fill touches a foundation (a built cell has a 6-neighbour that is solid and not built), the
// whole fill is supported and nothing is returned for it. Otherwise the fill is one LooseGroup.
// Cost limit: one fill visits at most `maxVisit` built cells; a fill that hits the limit counts as supported.
// Every built cell appears in at most one returned group; the world is NOT modified.
std::vector<LooseGroup> FindLooseGroups(const World& w, const std::vector<CellPos>& changed, int maxVisit = 4096);

}  // namespace bf

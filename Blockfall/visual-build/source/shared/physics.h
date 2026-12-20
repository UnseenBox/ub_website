// Deterministic player movement used by the server (authority) and the client (prediction).
#pragma once
#include <cstdint>
#include "items.h"
#include "vec3.h"
#include "world.h"

namespace bf {

enum InputButtons : uint8_t { BtnJump = 1, BtnSprint = 2 };

struct PlayerInput {
  uint32_t seq = 0;
  int8_t moveF = 0;    // -1 back, 0, +1 forward
  int8_t moveR = 0;    // -1 left, 0, +1 right
  uint8_t buttons = 0;
  float yaw = 0, pitch = 0;
};

struct MoveState {
  V3 pos;              // feet position (center of the box bottom)
  V3 vel;
  bool onGround = false;
};

void StepPlayer(MoveState& s, const PlayerInput& in, const World& w, float dt, const MoveMods& mods = MoveMods{});

inline V3 PlayerBoxMin(const V3& p) { return {p.x - kPlayerHalfWidth, p.y, p.z - kPlayerHalfWidth}; }
inline V3 PlayerBoxMax(const V3& p) { return {p.x + kPlayerHalfWidth, p.y + kPlayerHeight, p.z + kPlayerHalfWidth}; }

// Ray vs axis-aligned box (slab test). Returns distance or -1.
float RayBox(const V3& o, const V3& d, const V3& mn, const V3& mx, float maxDist);

} // namespace bf

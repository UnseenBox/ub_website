#include "physics.h"
#include <algorithm>
#include <cmath>

namespace bf {

namespace {
constexpr float kSkin = 0.001f;

bool Blocked(const World& w, const V3& p) { return w.BoxOverlapsSolid(PlayerBoxMin(p), PlayerBoxMax(p)); }
}  // namespace

void StepPlayer(MoveState& s, const PlayerInput& in, const World& w, float dt, const MoveMods& mods) {
  // Desired horizontal velocity
  V3 f = ForwardFlat(in.yaw), r = RightFlat(in.yaw);
  V3 wish = f * float(in.moveF) + r * float(in.moveR);
  float wl = Len(wish);
  if (wl > 1e-4f) wish = wish * (1.0f / wl);
  float speed = (in.buttons & BtnSprint) && in.moveF > 0 ? kSprintSpeed : kWalkSpeed;
  if (mods.frozen) speed = 0;
  V3 target = wish * (speed * mods.speed);

  float rate;
  if (mods.noControl) {
    // knocked / ragdoll: no steering; on the ground the body slides to a stop
    target = {0, 0, 0};
    rate = s.onGround ? kGroundAccel * 0.25f * mods.traction : 0.0f;
  } else if (s.onGround) {
    rate = kGroundAccel * mods.traction;
  } else {
    rate = wl > 1e-4f ? kAirAccel : 0.4f;
  }
  float k = std::min(1.0f, rate * dt);
  s.vel.x += (target.x - s.vel.x) * k;
  s.vel.z += (target.z - s.vel.z) * k;

  const bool canJump = !mods.frozen && !mods.noControl;
  if ((in.buttons & BtnJump) && s.onGround && canJump) { s.vel.y = kJumpSpeed * mods.jump; s.onGround = false; }
  float maxFall = mods.maxFall > 0 ? mods.maxFall : kMaxFallSpeed;
  s.vel.y -= kGravity * dt;
  if (s.vel.y < -maxFall) s.vel.y = std::min(-maxFall, s.vel.y + kGravity * 2 * dt);  // feather: ease to the cap

  // Axis-separated movement. Max speed * dt < 1 cell, so a single correction per axis suffices.
  V3 p = s.pos;
  bool landed = false;
  float impact = 0;  // downward speed at landing
  const float bounce = mods.bounce;

  p.x += s.vel.x * dt;
  if (Blocked(w, p)) {
    if (s.vel.x > 0) p.x = std::floor(p.x + kPlayerHalfWidth) - kPlayerHalfWidth - kSkin;
    else p.x = std::floor(p.x - kPlayerHalfWidth) + 1 + kPlayerHalfWidth + kSkin;
    if (Blocked(w, p)) p.x = s.pos.x;
    s.vel.x = (bounce > 0 && std::fabs(s.vel.x) > 2.0f) ? -s.vel.x * bounce : 0.0f;
  }
  p.z += s.vel.z * dt;
  if (Blocked(w, p)) {
    if (s.vel.z > 0) p.z = std::floor(p.z + kPlayerHalfWidth) - kPlayerHalfWidth - kSkin;
    else p.z = std::floor(p.z - kPlayerHalfWidth) + 1 + kPlayerHalfWidth + kSkin;
    if (Blocked(w, p)) p.z = s.pos.z;
    s.vel.z = (bounce > 0 && std::fabs(s.vel.z) > 2.0f) ? -s.vel.z * bounce : 0.0f;
  }
  p.y += s.vel.y * dt;
  if (Blocked(w, p)) {
    if (s.vel.y <= 0) { p.y = std::floor(p.y) + 1; landed = true; impact = -s.vel.y; }
    else p.y = std::floor(p.y + kPlayerHeight) - kPlayerHeight - kSkin;
    if (Blocked(w, p)) p.y = s.pos.y;
    s.vel.y = 0;
  }
  s.pos = p;

  if (landed) {
    s.onGround = true;
    const bool held = (in.buttons & BtnJump) != 0;
    if (mods.pogo && !mods.frozen && impact > (held ? kPogoMinImpact : kPogoSettle)) {
      // pogo: the faster you come down, the higher you go back up; holding jump pumps it
      float up = impact * kPogoGain + ((in.buttons & BtnJump) ? kPogoJumpKick : 0.0f);
      s.vel.y = std::min(kPogoMaxBounce, std::max(kPogoMinBounce, up));
      s.onGround = false;
    } else if (bounce > 0 && impact > 4.0f) {
      s.vel.y = impact * bounce;  // a tumbling body bounces off the floor
      s.onGround = false;
    }
  } else {
    V3 probe = p;
    probe.y -= 0.02f;
    s.onGround = s.vel.y <= 0 && Blocked(w, probe);
  }
  // the airbag cushion throws you back up
  if (s.onGround) {
    int fx = int(std::floor(p.x)), fy = int(std::floor(p.y - 0.05f)), fz = int(std::floor(p.z));
    if (w.Get(fx, fy, fz) == CellAirbag && impact > 3.0f) { s.vel.y = std::max(kAirbagBounce * 0.6f, impact * 0.5f); s.onGround = false; }
  }
}

float RayBox(const V3& o, const V3& d, const V3& mn, const V3& mx, float maxDist) {
  float t0 = 0, t1 = maxDist;
  const float* po = &o.x; const float* pd = &d.x; const float* pmn = &mn.x; const float* pmx = &mx.x;
  for (int a = 0; a < 3; ++a) {
    if (std::fabs(pd[a]) < 1e-8f) {
      if (po[a] < pmn[a] || po[a] > pmx[a]) return -1;
    } else {
      float inv = 1.0f / pd[a];
      float ta = (pmn[a] - po[a]) * inv, tb = (pmx[a] - po[a]) * inv;
      if (ta > tb) std::swap(ta, tb);
      t0 = std::max(t0, ta); t1 = std::min(t1, tb);
      if (t0 > t1) return -1;
    }
  }
  return t0;
}

}  // namespace bf

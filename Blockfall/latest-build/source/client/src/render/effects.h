// Fixed-size pools for short visual effects: particles, bullet tracers, explosions, damage numbers.
// Nothing is allocated after construction; when a pool is full the oldest entry is reused.
#pragma once
#include "raylib.h"

namespace bf::fx {

class Effects {
 public:
  void Update(float dt);
  void Draw3D() const;                         // inside BeginMode3D
  void Draw2D(const Camera3D& cam) const;      // after EndMode3D (damage numbers)

  void Burst(Vector3 p, Color c, int count, float speed, float size, float life, bool gravity = true);
  void Tracer(Vector3 from, Vector3 to, Color c);
  void Explosion(Vector3 p);
  void DamageNumber(Vector3 p, int value, Color c);
  void Clear();

 private:
  struct Particle { Vector3 p, v; Color c; float life = 0, max = 1, size = 0.1f; bool gravity = true; };
  struct TracerFx { Vector3 a, b; Color c; float life = 0; };
  struct Boom { Vector3 p; float t = -1; };
  struct DmgNum { Vector3 p; int value = 0; Color c; float t = -1; };

  static constexpr int kParticles = 600, kTracers = 24, kBooms = 12, kNums = 24;
  Particle parts_[kParticles];
  TracerFx tracers_[kTracers];
  Boom booms_[kBooms];
  DmgNum nums_[kNums];
  int nextPart_ = 0, nextTracer_ = 0, nextBoom_ = 0, nextNum_ = 0;
};

}  // namespace bf::fx

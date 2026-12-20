#include "effects.h"
#include "ui/font.h"
#include <cmath>
#include <cstdlib>

namespace bf::fx {

namespace {
float Rnd(float a, float b) { return a + (b - a) * float(std::rand() % 10000) / 10000.0f; }
}  // namespace

void Effects::Clear() {
  for (auto& p : parts_) p.life = 0;
  for (auto& t : tracers_) t.life = 0;
  for (auto& b : booms_) b.t = -1;
  for (auto& n : nums_) n.t = -1;
}

void Effects::Burst(Vector3 p, Color c, int count, float speed, float size, float life, bool gravity) {
  for (int i = 0; i < count; ++i) {
    Particle& q = parts_[nextPart_];
    nextPart_ = (nextPart_ + 1) % kParticles;
    float th = Rnd(0, 6.2832f), ph = Rnd(-1.2f, 1.4f), s = Rnd(0.3f, 1.0f) * speed;
    q.p = p;
    q.v = {std::cos(th) * std::cos(ph) * s, std::sin(ph) * s, std::sin(th) * std::cos(ph) * s};
    q.c = c;
    q.max = q.life = life * Rnd(0.6f, 1.0f);
    q.size = size * Rnd(0.6f, 1.2f);
    q.gravity = gravity;
  }
}

void Effects::Tracer(Vector3 from, Vector3 to, Color c) {
  TracerFx& t = tracers_[nextTracer_];
  nextTracer_ = (nextTracer_ + 1) % kTracers;
  t = {from, to, c, 0.12f};
}

void Effects::Explosion(Vector3 p) {
  Boom& b = booms_[nextBoom_];
  nextBoom_ = (nextBoom_ + 1) % kBooms;
  b = {p, 0};
  Burst(p, Color{255, 190, 60, 255}, 40, 9.0f, 0.22f, 0.7f, true);
  Burst(p, Color{90, 90, 90, 255}, 25, 4.0f, 0.35f, 1.2f, false);
}

void Effects::DamageNumber(Vector3 p, int value, Color c) {
  DmgNum& n = nums_[nextNum_];
  nextNum_ = (nextNum_ + 1) % kNums;
  n = {p, value, c, 0};
}

void Effects::Update(float dt) {
  for (auto& q : parts_) {
    if (q.life <= 0) continue;
    q.life -= dt;
    if (q.gravity) q.v.y -= 18.0f * dt;
    else { q.v.x *= 0.96f; q.v.y = q.v.y * 0.96f + 1.5f * dt; q.v.z *= 0.96f; }
    q.p.x += q.v.x * dt; q.p.y += q.v.y * dt; q.p.z += q.v.z * dt;
  }
  for (auto& t : tracers_) if (t.life > 0) t.life -= dt;
  for (auto& b : booms_) if (b.t >= 0) { b.t += dt; if (b.t > 0.6f) b.t = -1; }
  for (auto& n : nums_) if (n.t >= 0) { n.t += dt; n.p.y += 0.9f * dt; if (n.t > 1.0f) n.t = -1; }
}

void Effects::Draw3D() const {
  for (const auto& q : parts_) {
    if (q.life <= 0) continue;
    float k = q.life / q.max;
    float s = q.size * (0.4f + 0.6f * k);
    DrawCube(q.p, s, s, s, q.c);
  }
  for (const auto& t : tracers_) {
    if (t.life <= 0) continue;
    Color c = Fade(t.c, t.life / 0.12f);
    DrawCylinderEx(t.a, t.b, 0.025f, 0.025f, 4, c);
  }
  for (const auto& b : booms_) {
    if (b.t < 0) continue;
    float k = b.t / 0.6f;
    float r = 0.5f + 3.8f * std::sqrt(k);
    DrawSphereEx(b.p, r, 8, 10, Fade(Color{255, 160, 40, 255}, 0.55f * (1 - k)));
    DrawSphereEx(b.p, r * 0.6f, 6, 8, Fade(Color{255, 245, 200, 255}, 0.8f * (1 - k)));
  }
}

void Effects::Draw2D(const Camera3D& cam) const {
  Vector3 fwd = {cam.target.x - cam.position.x, cam.target.y - cam.position.y, cam.target.z - cam.position.z};
  for (const auto& n : nums_) {
    if (n.t < 0) continue;
    Vector3 d = {n.p.x - cam.position.x, n.p.y - cam.position.y, n.p.z - cam.position.z};
    if (d.x * fwd.x + d.y * fwd.y + d.z * fwd.z <= 0) continue;  // behind the camera
    Vector2 s = GetWorldToScreen(n.p, cam);
    const char* txt = TextFormat("%d", n.value);
    int fs = 26;
    int w = ui::FMeasure(txt, float(fs));
    float a = n.t < 0.7f ? 1.0f : 1.0f - (n.t - 0.7f) / 0.3f;
    ui::FText(txt, float(int(s.x) - w / 2 + 2), s.y + 2, float(fs), Fade(BLACK, 0.6f * a));
    ui::FText(txt, float(int(s.x) - w / 2), s.y, float(fs), Fade(n.c, a));
  }
}

}  // namespace bf::fx

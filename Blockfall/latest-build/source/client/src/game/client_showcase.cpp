// Showcase camera for promotional videos (?showcase=1): the page joins a room with bots, the HUD and the
// view model are hidden and an automatic "director" cuts between shots of the most active players:
//   1 wide   - slow orbit around the whole arena (pillars, island, gas)
//   2 chase  - behind and above a player, following them
//   3 orbit  - slow circle around a player
//   4 shoulder - over a player's shoulder, looking where they aim (reads like third-person gameplay)
// bf_cine(mode) from the page forces one shot type (1..4) or goes back to the director (0).
#include <algorithm>
#include <cmath>
#include "game/client_game.h"
#include "platform/browser.h"

namespace bf {

bool ClientGame::Showcase() const { return platform::ShowcaseMode() >= 0; }

// The most interesting living player: recently shooting / swinging / hit, close to others, and in the air
// above the gas. The current target is kept unless something clearly better happens.
int ClientGame::PickShowcaseTarget(double now) const {
  int best = -1;
  float bestScore = -1e9f;
  for (const auto& kv : remotes_) {
    const RemotePlayer& r = kv.second;
    if (!r.renderAlive || r.pos.y < kVoidY + 5) continue;
    float s = 0;
    if (now - r.actionStart < 2.5) s += 4;
    if (r.hurt > 0) s += 2;
    if (r.walkAmount > 0.2f) s += 2;                   // moving: falling, bridging, chasing
    else s -= 1.5f;
    int near = 0;
    for (const auto& o : remotes_)
      if (o.first != kv.first && o.second.renderAlive && Len(o.second.pos - r.pos) < 14) ++near;
    s += float(std::min(near, 3)) * 1.5f;
    if (gasActive_ && r.pos.y < gasShown_ + 2) s -= 3;  // hidden inside the gas
    if (kv.first == cineTarget_ && s > 2) s += 2.5f;    // keep the shot steady while it is interesting
    s += float((kv.first * 7919 + int(now / 6)) % 10) * 0.05f;  // tie breaker that changes over time
    if (s > bestScore) { bestScore = s; best = kv.first; }
  }
  return best;
}

void ClientGame::UpdateShowcaseCamera(float dt, Camera3D& cam) {
  const double now = GetTime();
  const int forced = platform::ShowcaseMode();
  bool cut = false;

  // the target died: keep watching for a moment (the fall / the kill), then cut
  auto it = remotes_.find(cineTarget_);
  bool targetOk = it != remotes_.end() && it->second.renderAlive;
  if (!targetOk && cineTargetDeadAt_ < 0) cineTargetDeadAt_ = now;
  if (targetOk) cineTargetDeadAt_ = -1;

  double shotLen = cineType_ == 1 ? 6.0 : 5.0;
  bool countdown = roundState_ == int(proto::RoundState::Countdown);
  if (now - cineShotStart_ > shotLen || (cineType_ != 1 && cineTargetDeadAt_ >= 0 && now - cineTargetDeadAt_ > 1.8) ||
      (forced > 0 && forced != cineType_)) {
    ++cineShot_;
    if (forced > 0) cineType_ = forced;
    else if (countdown) cineType_ = 1;
    else {
      static const int kCycle[] = {2, 4, 3, 2, 4, 1};
      cineType_ = kCycle[cineShot_ % 6];
    }
    int t = PickShowcaseTarget(now);
    if (t >= 0 && t != cineTarget_) cineTarget_ = t;
    else if (t < 0) cineType_ = 1;
    cineTargetDeadAt_ = -1;
    cineShotStart_ = now;
    cineAngle_ = float(cineShot_) * 2.1f;
    cut = true;
  }
  it = remotes_.find(cineTarget_);
  if (it == remotes_.end() && cineType_ != 1) cineType_ = 1;

  V3 pos, look;
  float fov = 70;
  float follow = 3.5f;  // smoothing speed (1/s)
  float shotT = float(now - cineShotStart_);
  if (cineType_ == 1 || it == remotes_.end()) {
    float a = cineAngle_ + shotT * 0.09f;
    pos = V3{std::cos(a) * 48.0f, 40.0f, std::sin(a) * 48.0f};
    look = V3{0, gasActive_ ? std::max(12.0f, gasShown_ + 4) : 16.0f, 0};
    fov = 62;
    follow = 50;  // exact orbit, no lag
  } else {
    const RemotePlayer& r = it->second;
    V3 head = r.pos + V3{0, 1.5f, 0};
    if (cineType_ == 2) {
      V3 f = ForwardFlat(r.yaw);
      pos = head - f * 5.5f + V3{0, 2.2f, 0};
      look = head + f * 3.0f;
      follow = 3.0f;
    } else if (cineType_ == 3) {
      float a = cineAngle_ + shotT * 0.35f;
      pos = head + V3{std::cos(a) * 6.5f, 1.8f, std::sin(a) * 6.5f};
      look = head;
      fov = 62;
      follow = 6.0f;
    } else {
      V3 d = DirFromYawPitch(r.yaw, std::clamp(r.pitch, -0.6f, 0.6f));
      V3 right = RightFlat(r.yaw);
      V3 eye = r.pos + V3{0, kEyeHeight, 0};
      pos = eye - d * 2.6f + right * 0.8f + V3{0, 0.45f, 0};
      look = eye + d * 12.0f;
      follow = 8.0f;
    }
    // keep the camera out of blocks: pull it in front of anything between the player and the camera
    V3 to = pos - head;
    float dist = Len(to);
    if (dist > 0.1f) {
      RayHit h = world_.Raycast(head, Norm(to), dist);
      if (h.hit) pos = head + Norm(to) * std::max(0.8f, h.dist - 0.35f);
    }
  }
  if (cut || (cinePos_.y == 0 && cinePos_.x == 0)) {
    cinePos_ = pos;
    cineLook_ = look;
  } else {
    float k = 1.0f - std::exp(-dt * follow);
    float kl = 1.0f - std::exp(-dt * follow * 1.6f);
    cinePos_ += (pos - cinePos_) * k;
    cineLook_ += (look - cineLook_) * kl;
  }
  cam.position = Vector3{cinePos_.x, cinePos_.y, cinePos_.z};
  cam.target = Vector3{cineLook_.x, cineLook_.y, cineLook_.z};
  cam.fovy = fov;
}

}  // namespace bf

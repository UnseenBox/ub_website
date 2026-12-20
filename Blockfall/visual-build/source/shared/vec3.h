// Minimal 3D vector used by shared simulation code (no raylib dependency).
#pragma once
#include <cmath>

namespace bf {

struct V3 {
  float x = 0, y = 0, z = 0;
  V3() = default;
  constexpr V3(float X, float Y, float Z) : x(X), y(Y), z(Z) {}
  V3 operator+(const V3& o) const { return {x + o.x, y + o.y, z + o.z}; }
  V3 operator-(const V3& o) const { return {x - o.x, y - o.y, z - o.z}; }
  V3 operator*(float s) const { return {x * s, y * s, z * s}; }
  V3& operator+=(const V3& o) { x += o.x; y += o.y; z += o.z; return *this; }
  V3& operator-=(const V3& o) { x -= o.x; y -= o.y; z -= o.z; return *this; }
  V3& operator*=(float s) { x *= s; y *= s; z *= s; return *this; }
};

inline float Dot(const V3& a, const V3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline float Len(const V3& a) { return std::sqrt(Dot(a, a)); }
inline V3 Norm(const V3& a) { float l = Len(a); return l > 1e-6f ? a * (1.0f / l) : V3{0, 0, 0}; }
inline bool Finite(const V3& a) { return std::isfinite(a.x) && std::isfinite(a.y) && std::isfinite(a.z); }

// yaw: radians, 0 looks toward -Z, positive turns toward -X (counter-clockwise seen from above).
// pitch: radians, positive looks up.
inline V3 DirFromYawPitch(float yaw, float pitch) {
  float cp = std::cos(pitch);
  return {-std::sin(yaw) * cp, std::sin(pitch), -std::cos(yaw) * cp};
}
inline V3 ForwardFlat(float yaw) { return {-std::sin(yaw), 0, -std::cos(yaw)}; }
inline V3 RightFlat(float yaw) { return {std::cos(yaw), 0, -std::sin(yaw)}; }

constexpr float kPi = 3.14159265358979f;

} // namespace bf

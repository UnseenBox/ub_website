// Character look (main menu customization): body type, skin, hair, hat, shirt, pants, shoes.
// Shared by the server (validation, random bot looks) and the client (drawing, menu).
// The menu in web/shell.html has the same option lists (names + order) - keep them in sync.
#pragma once
#include <cstdint>
#include <random>
#include <string>
#include "cosmetics.h"

namespace bf {

enum LookPart : int {
  LookBody = 0, LookSkin, LookHair, LookHat, LookShirt, LookPants, LookShoes,
  // equipped shop cosmetics (0 = none, else the id in shared/cosmetics.h): purely visual
  LookCSkin, LookCHat, LookCFace, LookCBack, LookCWeapon, LookCTrail, LookCTomb,
  LookPartCount
};
constexpr int kLookBaseParts = 7;          // the free character-creator parts; cosmetic part i = kLookBaseParts + CosCat

// Number of options per part (index 0 is always a valid default).
constexpr int kLookOptions[LookPartCount] = {
    2,   // body:  0 male, 1 female
    5,   // skin tones
    6,   // hair colors
    9,   // hats:  none, cap, beanie, top hat, cowboy, crown, headband, viking, party
    10,  // shirts: tee colors and styles
    6,   // pants colors
    7,   // shoes
    int(sizeof(kSkins) / sizeof(kSkins[0])) + 1, int(sizeof(kHats) / sizeof(kHats[0])) + 1,
    int(sizeof(kFaces) / sizeof(kFaces[0])) + 1, int(sizeof(kBacks) / sizeof(kBacks[0])) + 1,
    int(sizeof(kWeapons) / sizeof(kWeapons[0])) + 1, int(sizeof(kTrails) / sizeof(kTrails[0])) + 1,
    int(sizeof(kTombs) / sizeof(kTombs[0])) + 1,
};

struct Look {
  uint8_t part[LookPartCount] = {0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0};
  int Cos(int cat) const { return part[kLookBaseParts + cat]; }
  int Get(LookPart p) const { return part[p]; }
};

inline Look SanitizeLook(const int* v, int n) {
  Look l;
  for (int i = 0; i < LookPartCount; ++i) {
    int x = i < n ? v[i] : l.part[i];
    if (x < 0 || x >= kLookOptions[i]) x = 0;
    l.part[i] = uint8_t(x);
  }
  return l;
}

template <class Rng>
Look RandomLook(Rng& rng) {
  Look l;
  for (int i = 0; i < kLookBaseParts; ++i) l.part[i] = uint8_t(std::uniform_int_distribution<int>(0, kLookOptions[i] - 1)(rng));
  // most bots wear a hat, not all of them
  if (std::uniform_int_distribution<int>(0, 2)(rng) == 0) l.part[LookHat] = 0;
  // some bots show off shop cosmetics (so players see what exists)
  for (int i = kLookBaseParts; i < LookPartCount; ++i)
    if (std::uniform_int_distribution<int>(0, 3)(rng) == 0)
      l.part[i] = uint8_t(std::uniform_int_distribution<int>(1, kLookOptions[i] - 1)(rng));
  return l;
}

// Player names: CrazyGames usernames (6-20 chars: letters, digits, '.', '_') or generated guest names.
// Anything else is stripped; an empty result becomes "Player".
inline std::string SanitizeName(const std::string& in) {
  std::string out;
  for (char c : in) {
    if (out.size() >= 20) break;
    bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '.' || c == '_' ||
              c == '-';
    if (ok) out += c;
  }
  if (out.empty()) out = "Player";
  return out;
}

}  // namespace bf

// First-time training (Milestone 1): a short course that teaches the real controls with the real game. The
// server runs an ordinary room in "training" mode (no rounds, a target dummy, items on request); this file only
// decides which objective is shown and when it is done. Completion is reported to the page
// (bfGameEvent "tutorial_done"), which saves it and opens character creation.
#include <algorithm>
#include <cmath>
#include "game/client_game.h"

namespace bf {

namespace {
struct TutStep { const char* title; const char* text; };
constexpr TutStep kSteps[] = {
    {"Click to start", "Click the game to take control"},                                  // 0
    {"Look around", "Move the mouse to look"},                                               // 1
    {"Walk", "W A S D to walk around the deck"},                                             // 2
    {"Jump", "SPACE to jump - jump 3 times"},                                                 // 3
    {"Mind the edge", "Drop to the small platform below. Falls hurt!"},                      // 4
    {"Heal up", "Pick the Apple (1-9 or wheel), click to eat"},                              // 5
    {"Build up", "Right-click places blocks. Jump + place under you!"},                      // 6
    {"Push!", "Blast the dummy off with the Gust Cannon"},                                    // 7
    {"Survive the fall", "Jump off the deck - the Airbag saves you once"},                    // 8
    {"Training complete!", "Get ready for the real thing"},                                   // 9
};
constexpr int kTutSteps = int(sizeof(kSteps) / sizeof(kSteps[0]));
}  // namespace

void ClientGame::TutorialAdvance() {
  ++tutStep_;
  tutStepAt_ = GetTime();
  tutDoneFlash_ = 1.0f;
  tutProgress_ = 0;
  Sfx(tutStep_ >= kTutSteps - 1 ? SfxMilestone : SfxItem);
  if (tutStep_ >= 5 && tutStep_ <= 8) net_.Send("{\"t\":\"tut\",\"s\":" + std::to_string(tutStep_) + "}");
  if (tutStep_ == kTutSteps - 1) {
    ShowBanner("TRAINING COMPLETE!", "Now make your character", Color{120, 255, 160, 255}, 3.0f);
    platform::GameEvent("tutorial_step", tutStep_);
  } else {
    platform::GameEvent("tutorial_step", tutStep_);
  }
}

void ClientGame::TutorialOnSpawn() {
  if (!training_) return;
  // died while learning to drop / heal / build: start that part again from the deck
  if (tutStep_ >= 5 && tutStep_ <= 6) { tutStep_ = 4; tutStepAt_ = GetTime(); }
  if (tutStep_ >= 5 && tutStep_ <= 8) net_.Send("{\"t\":\"tut\",\"s\":" + std::to_string(tutStep_) + "}");
}

void ClientGame::UpdateTutorial(float dt) {
  if (!training_ || phase_ != Phase::Playing) return;
  tutDoneFlash_ = std::max(0.0f, tutDoneFlash_ - dt * 1.5f);
  const double now = GetTime();
  if (now - tutStepAt_ < 0.8) return;  // a short beat between objectives
  const float top = float(kPillarTop);
  const V3 feet = pred_.pos;
  switch (tutStep_) {
    case 0:
      if (platform::PointerLocked()) TutorialAdvance();
      break;
    case 1:
      tutProgress_ = std::min(1.0f, tutLook_ / 3.0f);
      if (tutLook_ >= 3.0f) TutorialAdvance();
      break;
    case 2:
      tutProgress_ = std::min(1.0f, tutWalk_ / 8.0f);
      if (tutWalk_ >= 8.0f) TutorialAdvance();
      break;
    case 3:
      tutProgress_ = std::min(1.0f, float(tutJumps_) / 3.0f);
      if (tutJumps_ >= 3) TutorialAdvance();
      break;
    case 4:
      tutProgress_ = -1;
      if (alive_ && pred_.onGround && feet.y < top - 3.0f && feet.y > top - 9.0f) TutorialAdvance();
      break;
    case 5: {
      bool hasApple = false;
      for (const auto& sl : inv_) hasApple = hasApple || (sl.item == ItemApple && sl.count > 0);
      tutProgress_ = float(hp_) / float(kMaxHealth);
      if (now - tutStepAt_ > 1.5 && (!hasApple || (hp_ >= kMaxHealth && now - tutStepAt_ > 5.0))) TutorialAdvance();
      break;
    }
    case 6:
      tutProgress_ = std::clamp((feet.y - (top - 6.0f)) / 6.0f, 0.0f, 1.0f);
      if (alive_ && pred_.onGround && feet.y >= top - 0.1f) TutorialAdvance();
      break;
    case 7: {
      tutProgress_ = -1;
      bool dummyDown = false;
      for (const auto& kv : remotes_)
        if (!kv.second.alive || kv.second.pos.y < top - 3.0f) dummyDown = true;
      if (dummyDown || tutDummyHit_) TutorialAdvance();
      break;
    }
    case 8:
      tutProgress_ = -1;
      if (tutAirbag_ || (alive_ && pred_.onGround && feet.y < 12.0f)) TutorialAdvance();
      break;
    case 9:
      if (!tutReported_ && now - tutStepAt_ > 3.0) {
        tutReported_ = true;
        platform::GameEvent("tutorial_done", 1);  // the page saves it, leaves the room, opens character creation
      }
      break;
    default:
      break;
  }
}

void ClientGame::FillTutorialHud(ui::HudData& h) const {
  if (!training_ || tutStep_ < 0 || tutStep_ >= kTutSteps) return;
  h.tutTitle = kSteps[tutStep_].title;
  h.tutText = kSteps[tutStep_].text;
  h.tutStep = std::max(1, std::min(tutStep_, kTutSteps - 2));   // objectives 1..8 (0 = click, 9 = done)
  h.tutSteps = kTutSteps - 2;
  h.tutProgress = tutProgress_;
  h.tutDone = tutDoneFlash_;
}

}  // namespace bf

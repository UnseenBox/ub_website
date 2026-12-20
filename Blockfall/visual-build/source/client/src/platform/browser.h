// Browser integration: pointer-lock mouse deltas, canvas size, server URL, and the bridge to the HTML page
// (main menu, CrazyGames SDK, sound engine in web/shell.html).
#pragma once
#include <string>
#include "look.h"
#include "raylib.h"

namespace bf::platform {

void Init();
Vector2 TakeMouseDelta();          // accumulated pointer-lock movement since last call (pixels)
bool PointerLocked();
bool Azerty();   // the keyboard has Z where others have W (the page finds out, shell.html)
bool TestMode();                   // page opened with ?autotest=1 (automated tests)
// Showcase camera for promo videos: -1 off (normal game), 0 automatic director, 1 wide, 2 chase, 3 orbit,
// 4 over the shoulder. Turned on by ?showcase=1 (or =2..4); the page can change it with bf_cine(mode).
int ShowcaseMode();
void ViewportSize(int& w, int& h); // CSS size of the browser window
bool PlayerHosted();               // rooms are hosted in players' browsers (no dedicated server; see shell.html)
std::string ServerUrl();           // window.BF_SERVER, ?server=..., or ws://<page host>/ws
double NowMs();

// Requests from the page (menu buttons, invite links, CrazyGames join-room listener).
struct PlayRequest {
  int mode = 0;                    // 0 quick play, 1 create private room, 2 join room by code
  std::string code;
  bool bots = true;
  bool pub = false;                // mode 1: public room instead of private
};
bool TakePlayRequest(PlayRequest& out);
bool TakeLeaveRequest();
bool TakeVoteRequest(bool& yes);   // the pause menu's "vote to restart" button (bf_vote)
float MouseSensitivity();          // settings slider in the page (window.bfSettings.sens), 1 = default
// Name + look chosen in the menu (changes whenever the player edits the character).
bool TakeProfile(std::string& name, Look& look);

// Notifications to the page.
void SetOverlay(const char* state, const char* message);  // "menu", "connecting", "playing", "error"
void NotifyRoom(const std::string& code, bool priv, int humans, int maxPlayers);  // joined / roster changed
void NotifyLeftRoom();
void PlaySfx(int id, float volume, float pan);              // see SfxId in game/sounds.h
void SetMusic(int track);                                    // 0 off, 1 menu, 2 game
bool TakePreview(int& cat, int& id);                        // shop preview on the menu character (cat -1 none)
void Reward(const std::string& json);                        // match reward message -> window.bfReward(obj)
void GameEvent(const char* name, int n);                     // window.bfGameEvent(name, n): stats / tutorial
inline void ReportMilestone(int n) { GameEvent("milestone", n); }

}  // namespace bf::platform

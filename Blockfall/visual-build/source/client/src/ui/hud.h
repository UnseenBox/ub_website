// 2D HUD: crosshair, health, 9-slot inventory with item icons, buffs, round banner and timers, item pop-up,
// scoreboard, kill feed, messages, F3 debug overlay.
// The game fills HudData each frame; DrawHud only draws (raylib 2D calls, no allocation).
// Item ids are the ItemType values from items.h; buffs are the Buff values from items.h.
#pragma once
#include "items.h"
#include "raylib.h"

namespace bf::ui {

struct ScoreRow {
  int id = 0, slot = 0, kills = 0, deaths = 0, wins = 0, hp = 0;
  bool alive = true, me = false;
  const char* name = "";
  bool bot = false;
};

struct FeedLine {           // "[left name] picture [right name]"
  char left[24] = {0}, right[24] = {0};
  Color leftC = WHITE, rightC = WHITE;
  int icon = 0;            // icon code (ui/icons.h): an item or a glyph
  float age = 0;           // seconds since it appeared (fade out between 4 and 5 s)
};

struct DebugInfo {
  int fps = 0, tickRate = 0, snapRate = 0, playerId = -1, slot = -1, players = 0;
  float pingMs = -1;       // <0 unknown
  const char* conn = "";
  float pos[3] = {0, 0, 0}, vel[3] = {0, 0, 0};
  bool onGround = false;
  int pendingInputs = 0, chunksDrawn = 0, remotePlayers = 0, projectiles = 0;
  float reconcileError = 0;  // world units of the last prediction correction
  float kbIn = 0, kbOut = 0; // network KB/s
  unsigned serverTick = 0;
};

// Round states (same numbers as the server's proto::RoundState)
enum HudRound : int { HudWarmup = 0, HudCountdown = 1, HudLive = 2, HudOver = 3 };

// What the training prompt shows (see HudData::tutPrompt)
enum TutPrompt : int { TutNone = 0, TutLookAt, TutWalkTo, TutJump, TutSelect, TutClick, TutHoldClick, TutTower };

struct HudData {
  int screenW = 0, screenH = 0;
  int mySlot = 0;            // my color slot

  int hp = 100, maxHp = 100;
  bool alive = true;
  bool spectating = false;   // dead (or joined mid-round) and watching with the free camera
  float respawnIn = 0;       // seconds, warm-up respawn when dead (0 = no respawn coming)

  InvSlot inv[kInvSlots];    // item + count per slot (count 0 = empty)
  int selected = 0;          // selected slot 0..8
  float selectedNameT = 0;   // 0..1, fade of the selected item's name shown above the hotbar after switching
  float useReady = 1;        // 0..1 cooldown of the held item (1 = ready)
  float buffLeft[BuffCount] = {0, 0, 0, 0, 0};  // seconds left per buff (0 = off)
  bool buildTargetShown = false, buildTargetValid = false;

  // round
  int roundState = HudWarmup;
  int roundNo = 0;
  int alivePlayers = 0;      // players still alive in the round
  float roundTimeLeft = 0;   // countdown / winner screen: seconds left in that state; live: seconds until draw
  float nextItemIn = 0;      // seconds until everyone receives the next random item (0 = not running)
  int countdownNumber = 0;   // big "3", "2", "1" in the middle during the countdown (0 = none)
  bool gasActive = false;    // toxic gas released (rises every minute)
  float gasLevel = 0;        // world y of the gas surface
  float viewY = 0;           // my height (the marker on the gas meter)
  float gasRiseIn = 0;       // seconds to the next rise
  bool inGas = false;        // the camera is inside the gas: green screen
  float gasWarn = -1;        // live round before the gas: seconds until it is released (-1 = hidden)
  int matchPhase = 0;        // 0 gather, 1 warning, 2 gas
  bool knocked = false;      // I am ragdolling (big "KNOCKED!" hint)
  bool inBubble = false;     // riding a bubble: show the key that gets you out
  // Training guide: one action at a time. The prompt is a picture of the exact key / button to use now.
  bool tut = false;
  int tutStep = 0, tutSteps = 0;         // current objective (0-based) and how many there are
  const int* tutIcons = nullptr;         // icon code per objective (progress strip at the top)
  int tutPrompt = TutNone;
  unsigned tutKeys = 0;                  // TutWalkTo: W A S D bits that lead to the marker right now
  float tutAimX = 0, tutAimY = 0;        // TutLookAt: direction to move the mouse (-1..1, y down)
  const char* tutWord = nullptr;         // one or two words under the picture
  int tutSlot = -1;                      // hotbar slot that must be selected (glows, arrow above it)
  int tutItem = 0;                       // item shown next to the prompt
  int tutCount = 0, tutNeed = 0;         // pips: done / needed (0 = hidden)
  float tutProgress = -1;                // 0..1 bar above the prompt (<0 hidden)
  float tutDone = 0;                     // 1 = objective just completed (big green check), fades
  float tutUrge = 0;                     // 0..1 the player is stuck: the hints get bigger and louder
  bool tutMark = false;                  // there is a marker in the world ...
  bool tutMarkOn = false;                // ... and it is on screen (otherwise an arrow points to it)
  float tutMarkAngle = 0;

  // item received pop-up (shown under the crosshair for ~2.5 s)
  int popupItem = 0, popupCount = 0;
  float popupT = 0;          // 1 = just received, fades to 0; 0 = hidden
  bool popupFull = false;    // inventory was full, item lost

  int players = 0, maxPlayers = 10;
  int kills = 0, deaths = 0, wins = 0;
  bool connected = false;
  const char* connStatus = "";

  float damageFlash = 0;     // 0..1 red screen-edge flash when hit
  float hpNudge = 0;         // 0..1 the heart bounces ("already full")
  float healFlash = 0;       // 0..1 green screen-edge flash when healed
  float damageDirAngle = 0;  // radians, direction the damage came from relative to view (0 = ahead, +pi/2 = right)
  float damageDirT = 0;      // 0..1 visibility of the damage direction arrow
  float hitMarker = 0;       // 0..1 hit confirmation on the crosshair
  bool hitMarkerKill = false;

  ScoreRow rows[10];
  const char* roomCode = "";   // shown on the scoreboard
  bool roomPrivate = false;
  int rowCount = 0;
  bool showScoreboard = false;  // Tab held

  FeedLine feed[5];
  int feedCount = 0;

  const char* centerTitle = nullptr;  // big word (e.g. "FIGHT!", a winner's name), nullptr = none
  int centerIcon = 0;                 // big picture above it (icon code), 0 = none
  int centerIcon2 = 0;                // second, smaller picture next to the first (what did it)
  const char* centerWho = nullptr;    // name under the picture (the one who got you)
  Color centerWhoC = WHITE;
  float centerRing = -1, centerRingMax = 1;  // countdown ring under it (respawn), <0 hidden
  bool centerEye = false;             // "you are watching now"
  Color centerColor = WHITE;          // color of centerTitle
  bool waiting = false;               // alone in the warm-up: waiting for a second player

  // restart vote (voteLeft > 0 = a vote is open)
  float voteLeft = 0;
  int voteYes = 0, voteNo = 0, voteNeed = 0;
  int myVote = -1;            // -1 not voted, 0 no, 1 yes
  const char* voteCaller = "";

  // pickups: "+3 Blocks" toasts rising above the right end of the hotbar (age seconds, <0 unused); slot pop 0..1
  int toastItem[4] = {0, 0, 0, 0}, toastCount[4] = {0, 0, 0, 0};
  float toastAge[4] = {-1, -1, -1, -1};
  float slotPop[kInvSlots] = {};
  int coins = -1;             // coins this match (-1 hidden)
  float coinFlash = 0;        // 0..1 just earned coins

  float controlsT = 0;        // 0..1 visibility of the controls card (first join, or H)

  bool showDebug = false;
  DebugInfo dbg;
};

void DrawHud(const HudData& h);

// Item icon (2D shapes only) centered at (cx, cy), fitting in a size x size square. item = ItemType.
void DrawItemIcon(int item, float cx, float cy, float size);

}  // namespace bf::ui

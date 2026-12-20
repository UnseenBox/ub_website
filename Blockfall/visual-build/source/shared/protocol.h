// Blockfall network protocol, version kProtocolVersion.
// JSON text messages over WebSocket. Every message is an object with a type field "t".
// Network messages are plain structs here; game code converts them to/from its own state.
//
// Client -> Server
//   hello  {t,v,nm,lk,m,c,bt,pb}                   first message: v = protocol version, nm = name,
//                                                  lk = look [body,skin,hair,hat,shirt,pants,shoes],
//                                                  m = 0 quick play / 1 create a room / 2 join room c / 3 training,
//                                                  bt = 1 fill a created room with bots, pb = 1 created room is public
//   rooms  {t,v}                                   instead of hello: ask for the public room list (the server
//                                                  answers with "rooms" and closes the connection)
//   in     {t,i:[[seq,f,r,btn,yaw,pitch],...]}     batched movement inputs (one per 1/60 s tick)
//   use    {t,s,y,p}                               use the item in inventory slot s, aimed at yaw y / pitch p
//   bld    {t,pl,c:[x,y,z]}                        pl=1 place a block (needs blocks held) at cell c, pl=0 remove
//   sel    {t,s}                                   selected inventory slot (0..kInvSlots-1)
//   ping   {t,c}                                   c = client time (ms)
//   vote   {t,y}                                   y = 1 start vote / vote yes, y = 0 vote no (only when a vote is open)
// Server -> Client
//   welcome {t,v,id,slot,tr,sr,mp,b,p,a,rm,pv,ps}  id, color slot, b = [[x,y,z,value]] cells that differ from
//                                                  the freshly generated arena, spawn position p, alive a,
//                                                  rm = room code, pv = private room, ps = roster [PlayerInfo]
//   pi      {t,id,s,nm,lk,bot}                     a player (or bot) joined the room: name, look, bot flag
//   rooms   {t,mx,r:[{c,n,h,b,s,t,al}]}            public rooms: code, host name, humans, bots, round state,
//                                                  seconds into the live round, players alive; mx = humans per room
//   reject  {t,why,c}                              c = "version" / "full" / "notfound" / "busy"
//   snap    {t,tk,ack,pl,gr,me,rd}                 world snapshot (kSnapshotRate per second)
//            pl: [{id,s,hp,h,k,d,w,a,g,p,v,y,pt,bf}]  h = held ItemType, w = round wins, bf = buff bits
//            gr: [{id,k,p}]                        projectiles, k = ItemType of the thrown item
//            me: {inv:[[item,count] x kInvSlots], bt:[buff seconds left x BuffCount], mv:myVote}
//                                                  mv = -1 not voted / 0 no / 1 yes
//            rd: {s,t,n,ni,al,wn,ga,gy,gt,vs,vy,vn,vq,vc}  round state, seconds left in state (live: until the
//                                                  draw), round number, seconds to the next item, players alive,
//                                                  last winner id, gas active, gas level (world y), seconds to the
//                                                  next rise (-1 = top reached),
//                                                  vs = vote seconds left, vy = yes count, vn = no count,
//                                                  vq = votes needed, vc = caller id (when vote is open)
//   reset   {t}                                    a new round starts: regenerate the arena (built blocks gone)
//   blk     {t,c,v}                                cell c changed to value v
//   ev      {t,e,a,b,n,w,p,q}                      gameplay event (EventKind e), see EventMsg
//   pong    {t,c,tk}                               echo of ping
//   blks    {t,c:[[x,y,z,v],...]}                  several cells changed at once (explosions, collapses, landings)
//   fall    {t,id,c:[[x,y,z,v],...]}               a loose structure starts falling: the cells become air and are
//                                                  drawn as one moving piece (offset in snap.en, kind EntFalling)
// v6 snapshot additions: pl[].ct = control state (Ctl), pl[].gb = block held by the gravity gun (cell value),
//   en: [{id,k,p,r,t,a}] world objects (EntKind): bubble, slime patch, gravity field, falling structure (p.y = offset)
//   rd.gw = seconds to the gas release (-1 = not counting), rd.ph = match phase (MatchPhase)
//   blks    {t,c:[[x,y,z,v],...]}                  several cells changed at once (explosions, collapses, landings)
//   fall    {t,id,c:[[x,y,z,v],...]}               a loose structure starts falling: the cells become air and are
//                                                  drawn as one moving piece (offset in snap.en, kind EntFalling)
// v6 snapshot additions: pl[].ct = control state (Ctl), pl[].gb = block held by the gravity gun (cell value),
//   en: [{id,k,p,r,t,a}] world objects (EntKind): bubble, slime patch, gravity field, falling structure (p.y = offset)
//   rd.gw = seconds to the gas release (-1 = not counting), rd.ph = match phase (MatchPhase)
#pragma once
#include <cstdint>
#include <string>
#include <vector>
#include <nlohmann/json.hpp>
#include "constants.h"
#include "items.h"
#include "look.h"
#include "physics.h"
#include "world.h"

namespace bf::proto {

using json = nlohmann::json;

enum class RoundState : int {
  Warmup = 0,     // fewer than 2 players: free play, respawns on, items every kItemInterval
  Countdown = 1,  // players frozen on their pillars
  Live = 2,       // last player standing wins; dead players spectate
  Over = 3,       // winner shown, then a new countdown
};

// Damage / kill causes besides item types (EventMsg.w)
constexpr int kCauseVoid = -1;
constexpr int kCauseFall = -2;
constexpr int kCauseGas = -3;

enum class EventKind : int {
  Join = 0,        // a = player id, b = color slot
  Leave = 1,       // a = player id
  Swing = 2,       // a = player id, w = item used for the melee swing (ItemNone = punch)
  Shot = 3,        // a = shooter, p = muzzle origin, q = end point, b = victim id or -1, n = 1 if a block was hit
  Throw = 4,       // a = thrower, w = item thrown
  Hit = 5,         // a = attacker (-1 none), b = victim, n = damage, w = cause (item or kCause*), p = point, q = knock
  Boom = 6,        // a = owner, w = ItemGrenade / ItemShockBomb, p = explosion center
  Kill = 7,        // a = killer (-1 none), b = victim, w = cause (item or kCause*), p = position
  Spawn = 8,       // a = player id, p = spawn position
  ItemGet = 9,     // a = player id, b = item, n = count (random drop)
  Heal = 10,       // a = player id, n = amount, w = item
  BuffOn = 11,     // a = player id, b = buff
  Warp = 12,       // a = player id, p = from, q = to
  RoundStart = 13, // n = round number
  RoundEnd = 14,   // a = winner id (-1 draw), n = round number
  Splash = 15,     // snowball impact: a = thrower, p = point
  CrateOpen = 16,  // a = player, b = loot item, n = count (0 = inventory full), p = crate cell center
  GasRelease = 17, // a = player who broke the first crate
  GasRise = 18,    // n = new gas level (world y)
  VoteStart = 19,  // a = caller id
  VoteEnd = 20,    // n = 1 passed / 0 failed / 2 cancelled
  Gust = 21,       // a = shooter, p = muzzle, q = direction
  Bubble = 22,     // a = owner, b = bubble id, n = 0 blown / 1 popped / 2 someone climbed in (w = rider), p = position
  Grab = 23,       // a = player, p = cell center, n = cell value (gravity gun picked up a block)
  Launch = 24,     // a = player, p = start, q = velocity, n = cell value
  Charge = 25,     // a = player, p = position, n = 0 planted / 1 exploded
  Airbag = 26,     // a = player, p = position
  Slime = 27,      // p = patch center (a slime ball landed)
  Orb = 28,        // a = owner, p = center (gravity field opened)
  Ragdoll = 29,    // a = player (knocked off their feet)
  FallLand = 30,   // a = falling structure id, p = landing center, n = cells
  GasWarning = 31, // n = seconds until the gas is released
  Milestone = 32,  // a = player, n = 1 survived the first gas wave
  Pickup = 33,     // a = player, b = item, n = count picked up, p = where
  Tombstone = 34,  // a = killer (-1 none), b = victim, n = killer's tombstone id (0 default, -1 environment), p = spot
  Count = 35
};

// Player control state (pl[].ct)
enum Ctl : int { CtlNormal = 0, CtlStagger = 1, CtlRagdoll = 2, CtlBubble = 3 };
// World objects in snap.en
enum EntKind : int { EntBubble = 1, EntSlime = 2, EntField = 3, EntFalling = 4, EntDrop = 5 };  // EntDrop: a = item, r = count, t = seconds left
// Live-round phase (rd.ph)
enum MatchPhase : int { PhaseGather = 0, PhaseWarning = 1, PhaseGas = 2 };

// ---------- Client -> Server ----------
enum class JoinMode : int { Quick = 0, Create = 1, Join = 2, Training = 3 };  // 3: first-time training room
struct Hello {
  int version = kProtocolVersion;
  std::string name;
  Look look;
  JoinMode mode = JoinMode::Quick;
  std::string code;        // room code for JoinMode::Join
  bool bots = true;        // JoinMode::Create: fill the room with bots
  bool pub = false;        // JoinMode::Create: public room (listed, quick play can land in it)
};
struct Inputs { std::vector<PlayerInput> list; };
struct Use { int slot = 0; float yaw = 0, pitch = 0; };
struct Build { bool place = true; CellPos cell; };
struct Select { int slot = 0; };
struct Ping { double clientMs = 0; };
struct Vote { bool yes = true; };

// ---------- Server -> Client ----------
struct PlayerInfo {
  int id = 0, slot = 0;
  std::string name;
  Look look;
  bool bot = false;
};
struct Welcome {
  int version = kProtocolVersion, id = 0, slot = 0, tickRate = kTickRate, snapRate = kSnapshotRate,
      maxPlayers = kMaxPlayers;
  std::vector<CellChange> blocks;
  V3 spawn;
  bool alive = true;
  std::string room;
  bool priv = false;
  std::vector<PlayerInfo> roster;  // everyone already in the room (including the new player)
};
struct Reject { std::string why, code; };
struct PlayerSnap {
  int id = 0, slot = 0, hp = 0, held = 0, kills = 0, deaths = 0, wins = 0, buffs = 0, ctl = 0, grabbed = 0;
  bool alive = false, onGround = false;
  V3 pos, vel;
  float yaw = 0, pitch = 0;
};
struct ProjectileSnap { int id = 0, kind = 0; V3 pos; };
struct EntitySnap { int id = 0, kind = 0, a = -1; V3 pos; float r = 0, t = 0; };
struct SelfSnap {
  InvSlot inv[kInvSlots];
  float buffLeft[BuffCount] = {0, 0, 0, 0, 0};
  float respawnIn = 0;
  int myVote = -1;  // -1 not voted / 0 no / 1 yes
};
struct RoundInfo {
  int state = 0, round = 0, alive = 0, winner = -1;
  float timeLeft = 0, nextItem = 0;
  bool gas = false;
  float gasLevel = -100, gasNextRise = 0;
  float voteLeft = 0;   // seconds left, 0 = no vote open
  int voteYes = 0, voteNo = 0, voteNeed = 0, voteCaller = -1;
  float gasWarn = -1;   // seconds to the gas release (-1 = not counting down)
  int phase = 0;        // MatchPhase
};
struct Snapshot {
  uint32_t tick = 0, ack = 0;
  std::vector<PlayerSnap> players;
  std::vector<ProjectileSnap> projectiles;
  std::vector<EntitySnap> entities;
  SelfSnap me;
  RoundInfo round;
};
struct Reset {};
struct BlockChange { CellPos cell; int value = 0; };
struct BlockBatch { std::vector<CellChange> list; };
struct FallStart { int id = 0; std::vector<CellChange> cells; };
struct EventMsg {
  EventKind kind = EventKind::Join;
  int a = -1, b = -1, n = 0, w = -1;
  V3 p, q;
};
struct Pong { double clientMs = 0; uint32_t tick = 0; };

// Encoders (return the JSON text to send)
std::string Encode(const Hello&);
std::string Encode(const Inputs&);
std::string Encode(const Use&);
std::string Encode(const Build&);
std::string Encode(const Select&);
std::string Encode(const Ping&);
std::string Encode(const Vote&);
std::string Encode(const Welcome&);
std::string Encode(const PlayerInfo&);
std::string Encode(const Reject&);
std::string Encode(const Snapshot&);
std::string Encode(const Reset&);
std::string Encode(const BlockChange&);
std::string Encode(const BlockBatch&);
std::string Encode(const FallStart&);
std::string Encode(const EventMsg&);
std::string Encode(const Pong&);

// Parsing: Parse() reads the text and the type; then call the matching Decode.
struct Parsed {
  bool ok = false;
  std::string type;
  json j;
};
Parsed Parse(const std::string& text);
bool Decode(const json&, Hello&);
bool Decode(const json&, Inputs&);
bool Decode(const json&, Use&);
bool Decode(const json&, Build&);
bool Decode(const json&, Select&);
bool Decode(const json&, Ping&);
bool Decode(const json&, Vote&);
bool Decode(const json&, Welcome&);
bool Decode(const json&, PlayerInfo&);
bool Decode(const json&, Reject&);
bool Decode(const json&, Snapshot&);
bool Decode(const json&, BlockChange&);
bool Decode(const json&, BlockBatch&);
bool Decode(const json&, FallStart&);
bool Decode(const json&, EventMsg&);
bool Decode(const json&, Pong&);

}  // namespace bf::proto

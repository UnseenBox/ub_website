// Round flow (warm-up -> countdown -> live -> over), pillar assignment and random item drops.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include "game_server.h"

namespace bf {

int GameServer::AliveInRound() const {
  int n = 0;
  for (const auto& kv : players_) n += (kv.second.joined && kv.second.alive && kv.second.inRound) ? 1 : 0;
  return n;
}
int GameServer::AliveHumansInRound() const {
  int n = 0;
  for (const auto& kv : players_)
    n += (kv.second.joined && !kv.second.bot && kv.second.alive && kv.second.inRound) ? 1 : 0;
  return n;
}

// A random pillar not used by any living player (and not in *taken). Falls back to any pillar.
int GameServer::FreePillar(std::vector<int>* taken) {
  bool used[kPillarCount] = {};
  for (const auto& kv : players_)
    if (kv.second.joined && kv.second.alive && kv.second.pillar >= 0) used[kv.second.pillar] = true;
  if (taken)
    for (int t : *taken) used[t] = true;
  int freeList[kPillarCount], n = 0;
  for (int i = 0; i < kPillarCount; ++i)
    if (!used[i]) freeList[n++] = i;
  int pick = n > 0 ? freeList[std::uniform_int_distribution<int>(0, n - 1)(rng_)]
                   : std::uniform_int_distribution<int>(0, kPillarCount - 1)(rng_);
  if (taken) taken->push_back(pick);
  return pick;
}

void GameServer::ResetArena() {
  world_.GenerateArena();
  projectiles_.clear();
  ClearPhysicsObjects();
  gasWarned_ = false;
  gasActive_ = false;
  gasLevel_ = gasTarget_ = -100.0f;
  gasTimer_ = 0;
  suddenDeath_ = false;
  suddenTop_ = 0;
  net_.broadcast(proto::Encode(proto::Reset{}));
}

void GameServer::UpdateRound() {
  const int joined = PlayerCount();
  if (training_) return;  // training room: free play on the pillar, items come from the tutorial steps
  auto giveAll = [&]() {
    for (auto& kv : players_)
      if (kv.second.joined && kv.second.alive && kv.second.inRound) GiveRandomItem(kv.second);
  };
  switch (state_) {
    case proto::RoundState::Warmup:
      itemTimer_ -= kTickDt;
      if (itemTimer_ <= 0) { itemTimer_ = cfg_.itemInterval; giveAll(); }
      if (joined >= 2) StartCountdown();
      break;
    case proto::RoundState::Countdown:
      stateTimer_ -= kTickDt;
      if (joined < 2) ToWarmup();
      else if (stateTimer_ <= 0) StartLive();
      break;
    case proto::RoundState::Live: {
      roundTime_ += kTickDt;
      // match phases: gather (descend, dig, build) -> warning -> the gas rises
      if (!gasActive_) {
        if (!gasWarned_ && roundTime_ >= cfg_.gatherTime) {
          gasWarned_ = true;
          proto::EventMsg w;
          w.kind = proto::EventKind::GasWarning;
          w.n = int(std::lround(cfg_.gasWarning));
          Event(w);
        }
        if (roundTime_ >= cfg_.gatherTime + cfg_.gasWarning) ReleaseGas(-1);
      }
      UpdateGas();
      UpdateVote();
      if (state_ != proto::RoundState::Live) break;  // a passed vote restarted the round this tick
      itemTimer_ -= kTickDt;
      if (itemTimer_ <= 0) { itemTimer_ = cfg_.itemInterval; giveAll(); }
      int alive = AliveInRound();
      // Every human is out (or joined mid-round) and bots fight on: the gas comes fast so the round ends soon.
      if (alive > 1 && !suddenDeath_ && HumanCount() > 0 && AliveHumansInRound() == 0) {
        suddenDeath_ = true;
        if (!gasActive_) ReleaseGas(-1);
        gasTimer_ = std::min(gasTimer_, kBotSuddenDeathInterval);
      }
      if (alive <= 1) {
        int winner = -1;
        for (const auto& kv : players_)
          if (kv.second.joined && kv.second.alive && kv.second.inRound) winner = kv.first;
        EndRound(winner);
      } else if (roundTime_ >= cfg_.roundMax) {
        EndRound(-1);
      } else if (suddenDeath_ && gasActive_ && gasLevel_ >= kGasMaxY) {
        // only bots left and the gas cannot rise any more: do not make the watching human wait for a stalemate
        suddenTop_ += kTickDt;
        if (suddenTop_ >= kBotSuddenDeathTopTime) EndRound(-1);
      }
      break;
    }
    case proto::RoundState::Over:
      stateTimer_ -= kTickDt;
      if (stateTimer_ <= 0) {
        if (joined >= 2) StartCountdown();
        else ToWarmup();
      }
      break;
  }
}

void GameServer::StartCountdown() {
  ++roundNo_;
  state_ = proto::RoundState::Countdown;
  stateTimer_ = cfg_.countdown;
  ResetArena();
  BalanceBots();
  // every connected player takes part: a fresh random pillar each, empty hands
  std::vector<int> taken;
  for (auto& kv : players_) kv.second.pillar = -1;
  for (auto& kv : players_) {
    ServerPlayer& p = kv.second;
    if (!p.joined) continue;
    p.inRound = true;
    SpawnOnPillar(p, FreePillar(&taken));
  }
  std::printf("[room %s] round %d: countdown, %d humans + %d bots\n", room_.c_str(), roundNo_, HumanCount(), BotCount());
  std::fflush(stdout);
}

void GameServer::StartLive() {
  state_ = proto::RoundState::Live;
  roundTime_ = 0;
  itemTimer_ = cfg_.itemInterval;
  for (auto& kv : players_) {          // reward stats start counting now
    ServerPlayer& p = kv.second;
    for (auto& v : p.stat) v = 0;
    p.itemMask = 0;
    p.aliveT = 0;
    p.lastPushT = -10;
    p.fromStart = p.joined && p.inRound && p.alive;
  }
  proto::EventMsg e;
  e.kind = proto::EventKind::RoundStart;
  e.n = roundNo_;
  Event(e);
  // everyone receives one random item the moment the round starts
  for (auto& kv : players_)
    if (kv.second.joined && kv.second.alive && kv.second.inRound) GiveRandomItem(kv.second);
}

void GameServer::EndRound(int winnerId) {
  state_ = proto::RoundState::Over;
  stateTimer_ = cfg_.overTime;
  lastWinner_ = winnerId;
  if (ServerPlayer* w = Find(winnerId)) ++w->wins;
  proto::EventMsg e;
  e.kind = proto::EventKind::RoundEnd;
  e.a = winnerId;
  e.n = roundNo_;
  Event(e);
  std::printf("[room %s] round %d over, winner %d\n", room_.c_str(), roundNo_, winnerId);
  std::fflush(stdout);
  SendRewards(winnerId);

  if (voteOpen_) CloseVote(2);  // the round ended another way: cancel the open restart vote
}

// Coins are computed here from the server's own record of the round (never from client claims) and sent to each
// human player as {t:"rwd", c: total, b: {fin, surv, kill, win, mile}, s: [stats by ChalStat]}. The page adds them
// to the saved wallet and the daily challenges. Training rooms, warm-up and short rounds pay nothing.
void GameServer::SendRewards(int winnerId) {
  if (training_) return;
  const CoinRules& R = kCoins;
  const bool longEnough = roundTime_ >= R.minRoundSec;
  for (auto& kv : players_) {
    ServerPlayer& p = kv.second;
    if (!p.joined || p.bot || !p.fromStart) continue;
    p.fromStart = false;
    int s[StatCount];
    for (int i = 0; i < StatCount; ++i) s[i] = p.stat[i];
    int items = 0;
    for (unsigned long long m = p.itemMask; m; m &= m - 1) ++items;
    s[StatItems] = items;
    s[StatAlive] = int(p.aliveT);
    s[StatWins] = (p.id == winnerId) ? 1 : 0;
    s[StatMatches] = longEnough ? 1 : 0;
    int fin = longEnough ? R.finish : 0;
    int surv = longEnough ? std::min(R.surviveCap, int(p.aliveT / R.surviveStep)) : 0;
    int kill = std::min(R.killCap, s[StatKills]) * R.perKill;
    int win = (longEnough && p.id == winnerId) ? R.win : 0;
    int mile = p.survivedGas ? R.milestone : 0;
    char buf[320];
    std::snprintf(buf, sizeof(buf),
                  "{\"t\":\"rwd\",\"c\":%d,\"b\":{\"fin\":%d,\"surv\":%d,\"kill\":%d,\"win\":%d,\"mile\":%d},"
                  "\"s\":[%d,%d,%d,%d,%d,%d,%d,%d,%d,%d]}",
                  fin + surv + kill + win + mile, fin, surv, kill, win, mile, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7],
                  s[8], s[9]);
    net_.send(p.id, buf);
  }
}

void GameServer::ToWarmup() {
  state_ = proto::RoundState::Warmup;
  itemTimer_ = cfg_.itemInterval;
  ResetArena();
  BalanceBots();
  std::vector<int> taken;
  for (auto& kv : players_) kv.second.pillar = -1;
  for (auto& kv : players_) {
    ServerPlayer& p = kv.second;
    if (!p.joined) continue;
    p.inRound = true;
    SpawnOnPillar(p, FreePillar(&taken));
    GiveRandomItem(p);
  }

  if (voteOpen_) CloseVote(2);  // the round ended another way: cancel the open restart vote
}

void GameServer::ReleaseGas(int openerId) {
  gasActive_ = true;
  gasLevel_ = gasTarget_ = kGasStartY;
  gasTimer_ = cfg_.gasInterval;
  proto::EventMsg e;
  e.kind = proto::EventKind::GasRelease;
  e.a = openerId;
  Event(e);
}

void GameServer::UpdateGas() {
  if (!gasActive_) return;
  gasTimer_ -= kTickDt;
  if (gasTimer_ <= 0 && gasTarget_ < kGasMaxY) {
    gasTimer_ = suddenDeath_ ? kBotSuddenDeathInterval : cfg_.gasInterval;
    gasTarget_ = std::min(gasTarget_ + cfg_.gasStep, kGasMaxY);
    proto::EventMsg e;
    e.kind = proto::EventKind::GasRise;
    e.n = int(std::lround(gasTarget_));
    Event(e);
  }
  if (gasLevel_ < gasTarget_) gasLevel_ = std::min(gasTarget_, gasLevel_ + kGasStep / kGasRiseTime * kTickDt);
}

bool GameServer::AddItem(ServerPlayer& p, int item, int count) {
  const ItemInfo& info = GetItemInfo(item);
  if (item <= ItemNone || item >= ItemCount || count <= 0) return false;
  bool any = false;
  // top up existing stacks first
  if (info.maxStack > 1)
    for (auto& sl : p.inv)
      if (count > 0 && sl.count > 0 && sl.item == item && sl.count < info.maxStack) {
        int add = std::min(count, info.maxStack - sl.count);
        sl.count += add;
        count -= add;
        any = true;
      }
  // then empty slots: the selected slot first when the hand is empty (the new item lands in the hand)
  for (int pass = 0; pass < 2 && count > 0; ++pass)
    for (int i = 0; i < kInvSlots && count > 0; ++i) {
      if ((pass == 0) != (i == p.held)) continue;
      InvSlot& sl = p.inv[i];
      if (sl.count > 0) continue;
      int add = std::min(count, info.maxStack);
      sl.item = item;
      sl.count = add;
      count -= add;
      any = true;
    }
  return any;
}

void GameServer::GiveRandomItem(ServerPlayer& p) {
  int total = 0;
  for (const auto& d : kDropTable) total += d.weight;
  const DropEntry* pick = &kDropTable[0];
  for (int attempt = 0; attempt < 3; ++attempt) {  // re-roll when it is the same item as last time
    int r = std::uniform_int_distribution<int>(0, total - 1)(rng_);
    for (const auto& d : kDropTable) {
      if (r < d.weight) { pick = &d; break; }
      r -= d.weight;
    }
    if (pick->item != p.lastDrop) break;
  }
  if (pick->item == ItemAirbag && p.airbagUsed) pick = &kDropTable[0];  // one airbag save per round
  p.lastDrop = pick->item;
  bool ok = AddItem(p, pick->item, pick->count);
  proto::EventMsg e;
  e.kind = proto::EventKind::ItemGet;
  e.a = p.id;
  e.b = pick->item;
  e.n = ok ? pick->count : 0;  // 0 = inventory full
  Event(e);
}

}  // namespace bf

// Restart vote: any human can call it during a live round; a strict majority of the humans in the room restarts
// the round at once. A vote that fails (no majority possible, or time out) gives its caller a cooldown.
namespace bf {

void GameServer::CloseVote(int result) {
  proto::EventMsg e;
  e.kind = proto::EventKind::VoteEnd;
  e.n = result;
  Event(e);
  std::printf("[room %s] vote by %d %s\n", room_.c_str(), voteCaller_,
              result == 1 ? "passed" : (result == 0 ? "failed" : "cancelled"));
  std::fflush(stdout);
  if (result == 0) voteCooldown_[voteCaller_] = kVoteCooldown;
  voteOpen_ = false;
  voteTimeLeft_ = 0;
  voteCaller_ = -1;
  voteMap_.clear();
}

void GameServer::UpdateVote() {
  for (auto& kv : voteCooldown_)
    if (kv.second > 0) kv.second = std::max(0.0f, kv.second - kTickDt);
  if (!voteOpen_) return;
  voteTimeLeft_ -= kTickDt;
  const int humans = HumanCount();
  const int needed = humans / 2 + 1;  // strict majority, recomputed as players come and go
  int yes = 0, no = 0;
  for (const auto& kv : voteMap_) {
    if (kv.second == 1) ++yes;
    else if (kv.second == 0) ++no;
  }
  if (yes >= needed) {
    CloseVote(1);
    if (PlayerCount() >= 2) StartCountdown();
    else ToWarmup();
  } else if (humans - no < needed || voteTimeLeft_ <= 0) {
    CloseVote(0);  // can no longer pass, or time is up
  }
}

void GameServer::HandleVote(int playerId, bool yes) {
  ServerPlayer* p = Find(playerId);
  if (!p || !p->joined || p->bot) return;  // only humans in the room vote
  if (voteOpen_) {
    voteMap_[playerId] = yes ? 1 : 0;      // a player may change their vote
    return;
  }
  if (!yes || state_ != proto::RoundState::Live) return;
  auto cd = voteCooldown_.find(playerId);
  if (cd != voteCooldown_.end() && cd->second > 0) return;  // their last vote failed recently
  voteOpen_ = true;
  voteTimeLeft_ = kVoteTime;
  voteCaller_ = playerId;
  voteMap_.clear();
  voteMap_[playerId] = 1;  // the caller votes yes
  proto::EventMsg e;
  e.kind = proto::EventKind::VoteStart;
  e.a = playerId;
  Event(e);
  std::printf("[room %s] vote to restart started by %d\n", room_.c_str(), playerId);
  std::fflush(stdout);
}

}  // namespace bf

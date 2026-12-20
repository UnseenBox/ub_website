// State dump for the automated two-client test (tests/two_client_test.mjs). Read-only.
#include <nlohmann/json.hpp>
#include "client_game.h"
#include "platform/browser.h"

namespace bf {

const char* ClientGame::TestStateJson() {
  using nlohmann::json;
  auto v = [](const V3& p) { return json::array({p.x, p.y, p.z}); };
  json remotes = json::array();
  for (const auto& kv : remotes_) {
    const RemotePlayer& r = kv.second;
    remotes.push_back({{"id", r.id}, {"slot", r.slot}, {"hp", r.hp}, {"alive", r.alive}, {"pos", v(r.pos)},
                       {"held", r.held}, {"kills", r.kills}, {"deaths", r.deaths}, {"wins", r.wins},
                       {"buffs", r.buffs}, {"name", NameOf(r.id)}, {"look", json::array({LookOf(r.id).part[0],
                       LookOf(r.id).part[1], LookOf(r.id).part[2], LookOf(r.id).part[3], LookOf(r.id).part[4],
                       LookOf(r.id).part[5], LookOf(r.id).part[6]})}});
  }
  std::vector<CellPos> built;
  world_.CollectBuilt(built);
  json blocks = json::array();
  for (const auto& c : built) blocks.push_back(json::array({c.x, c.y, c.z}));
  json ev = json::array();
  for (int c : eventCount_) ev.push_back(c);
  json inv = json::array();
  for (const auto& sl : inv_) inv.push_back(json::array({sl.item, sl.count}));
  json buffs = json::array();
  for (float b : buffLeft_) buffs.push_back(b);
  const char* ph = phase_ == Phase::Menu ? "menu" : phase_ == Phase::Connecting ? "connecting"
                 : phase_ == Phase::Playing ? "playing" : "failed";
  json j = {{"phase", ph},
            {"conn", net_.StateName()},
            {"id", myId_},
            {"name", myName_},
            {"room", room_},
            {"private", roomPriv_},
            {"players", int(meta_.size())},
            {"humans", HumansInRoom()},
            {"slot", mySlot_},
            {"alive", alive_},
            {"hp", hp_},
            {"kills", kills_},
            {"deaths", deaths_},
            {"pos", v(RenderFeet())},
            {"vel", v(pred_.vel)},
            {"onGround", pred_.onGround},
            {"yaw", yaw_},
            {"pitch", pitch_},
            {"held", held_},
            {"heldItem", HeldItem()},
            {"inv", inv},
            {"buffs", buffs},
            {"wins", wins_},
            {"round", {{"state", roundState_}, {"n", roundNo_}, {"alive", roundAlive_}, {"winner", lastWinner_},
                       {"timeLeft", roundTimeLeft_}, {"nextItem", nextItemIn_}}},
            {"spec", json::array({specPos_.x, specPos_.y, specPos_.z})},
            {"placeValid", placeValid_},
            {"placeCell", json::array({placeCell_.x, placeCell_.y, placeCell_.z})},
            {"removable", removable_},
            {"hitCell", json::array({hitCell_.x, hitCell_.y, hitCell_.z})},
            {"remotes", remotes},
            {"blocks", blocks},
            {"events", ev},
            {"projectiles", projViews_.size()},
            {"pending", pending_.size()},
            {"reconcileErr", lastCorrection_},
            {"pingMs", pingMs_},
            {"fps", fps_},
            {"tut", {{"on", training_}, {"step", tutStep_}, {"part", tutPart_}, {"prompt", tutGuide_.prompt}, {"slot", tutGuide_.slot},
                     {"keys", tutGuide_.keys}, {"mark", tutGuide_.mark}, {"markPos", v(tutGuide_.markPos)}}},
            {"serverTick", serverTick_}};
  testJson_ = j.dump();
  return testJson_.c_str();
}

}  // namespace bf

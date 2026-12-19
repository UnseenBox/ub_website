// Player-hosted rooms: the same GameServer as the dedicated server, compiled to WebAssembly and run in a Web
// Worker of the hosting player's browser (web/host_worker.js drives it). One room per worker. Messages to
// players go out through postMessage; the page forwards them to the local client or over WebRTC.
#include <emscripten/emscripten.h>
#include <cstdio>
#include <memory>
#include <string>
#include <nlohmann/json.hpp>
#include "game/game_server.h"

using bf::GameServer;

EM_JS(void, js_host_send, (int pid, const char* text), { postMessage({ t: 'send', p: pid, d: UTF8ToString(text) }); });
EM_JS(void, js_host_bcast, (const char* text), { postMessage({ t: 'bcast', d: UTF8ToString(text) }); });
EM_JS(void, js_host_close, (int pid), { postMessage({ t: 'close', p: pid }); });

namespace {
std::unique_ptr<GameServer> g_room;
bool g_botsPlaced = false;
std::string g_info;
}  // namespace

extern "C" {

// code = room code, priv = private room, bots = fill with bots, fill = players a room with bots is topped up to
EMSCRIPTEN_KEEPALIVE void host_create(const char* code, int priv, int bots, int fill) {
  g_room = std::make_unique<GameServer>(GameServer::Net{
      [](int pid, const std::string& s) { js_host_send(pid, s.c_str()); },
      [](const std::string& s) { js_host_bcast(s.c_str()); },
      [](int pid) { js_host_close(pid); },
  });
  g_room->SetRoom(code, priv != 0, bots != 0);
  if (fill >= 2) g_room->SetBotTarget(fill);
  g_botsPlaced = false;
}

EMSCRIPTEN_KEEPALIVE int host_connect() { return g_room ? g_room->OnConnect() : -1; }

EMSCRIPTEN_KEEPALIVE void host_message(int pid, const char* text) {
  if (!g_room) return;
  g_room->OnMessage(pid, text);
  if (!g_botsPlaced && g_room->HumanCount() > 0) {  // the host joined: its bots arrive right away
    g_botsPlaced = true;
    g_room->BalanceBots();
  }
}

EMSCRIPTEN_KEEPALIVE void host_disconnect(int pid) {
  if (g_room) g_room->OnDisconnect(pid);
}

EMSCRIPTEN_KEEPALIVE void host_tick(int n) {
  if (!g_room) return;
  for (int i = 0; i < n; ++i) g_room->Tick();
}

// Room summary for the public room list (same fields as the dedicated server's "rooms" message rows).
EMSCRIPTEN_KEEPALIVE const char* host_info() {
  if (!g_room) return "{}";
  nlohmann::json j = {{"c", g_room->Room()},          {"n", g_room->HostName()},
                      {"h", g_room->HumanCount()},    {"b", g_room->BotCount()},
                      {"s", g_room->RoundStateInt()}, {"t", int(g_room->RoundTime())},
                      {"al", g_room->AliveCount()},   {"mx", bf::kMaxPlayers}};
  g_info = j.dump();
  return g_info.c_str();
}

}  // extern "C"

int main() { return 0; }

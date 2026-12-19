// Blockfall dedicated server: serves the web client over HTTP and runs the game over WebSocket (same port).
#include <algorithm>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <boost/asio.hpp>
#include "lobby.h"
#include "net/ws_server.h"

#ifdef _WIN32
#include <windows.h>
#include <timeapi.h>
#endif

int main(int argc, char** argv) {
  unsigned short port = bf::kDefaultPort;
  std::string web = "web";
  bool testMode = false;
  bool bots = true;
  int fill = bf::kBotFillTarget;
  for (int i = 1; i < argc; ++i) {
    if (!std::strcmp(argv[i], "--test")) testMode = true;  // automated tests only: allows {t:"give"} requests
    if (!std::strcmp(argv[i], "--port") && i + 1 < argc) port = (unsigned short)std::atoi(argv[++i]);
    else if (!std::strcmp(argv[i], "--web") && i + 1 < argc) web = argv[++i];
    else if (!std::strcmp(argv[i], "--bots") && i + 1 < argc) bots = std::atoi(argv[++i]) != 0;
    else if (!std::strcmp(argv[i], "--fill") && i + 1 < argc)   // players a room with bots is topped up to
      fill = std::max(2, std::min(bf::kMaxPlayers, std::atoi(argv[++i])));
  }
#ifdef _WIN32
  timeBeginPeriod(1);  // 1 ms timer resolution so the 60 Hz tick is even
#endif

  boost::asio::io_context io(1);
  bf::net::WsServer* srvPtr = nullptr;
  bf::Lobby game({
                     [&](int id, const std::string& s) { srvPtr->Send(id, s); },
                     [&](int id) { srvPtr->Close(id); },
                 },
                 testMode, bots, fill);
  if (testMode) std::printf("[server] TEST MODE: clients may request items\n");
  if (!bots) std::printf("[server] bots disabled\n");
  bf::net::WsServer server(io, port, web,
                           {[&] { return game.OnConnect(); },
                            [&](int id, const std::string& t) { game.OnMessage(id, t); },
                            [&](int id) { game.OnDisconnect(id); }});
  srvPtr = &server;
  if (!server.Start()) {
    std::fprintf(stderr, "[server] failed to start on port %u (already running?)\n", port);
    return 1;
  }

  // Fixed 60 Hz simulation with catch-up (never more than 10 ticks at once).
  using clock = std::chrono::steady_clock;
  const auto step = std::chrono::microseconds(1000000 / bf::kTickRate);
  auto next = clock::now() + step;
  boost::asio::steady_timer timer(io);
  std::function<void()> schedule = [&] {
    timer.expires_at(next);
    timer.async_wait([&](const boost::system::error_code& ec) {
      if (ec) return;
      int guard = 0;
      while (clock::now() >= next && guard++ < 10) {
        game.Tick();
        next += step;
      }
      if (clock::now() > next + step * 10) next = clock::now() + step;  // way behind: resync
      schedule();
    });
  };
  schedule();

  boost::asio::signal_set signals(io, SIGINT, SIGTERM);
  signals.async_wait([&](const boost::system::error_code&, int) {
    std::printf("[server] shutting down\n");
    io.stop();
  });

  std::printf("[server] Blockfall protocol v%d, %d Hz tick, %d Hz snapshots, rooms of %d players (max %d rooms)\n",
              bf::kProtocolVersion, bf::kTickRate, bf::kSnapshotRate, bf::kMaxPlayers, bf::kMaxRooms);
  std::printf("[server] READY http://localhost:%u/  (web root: %s)\n", port, web.c_str());
  std::fflush(stdout);
  io.run();
#ifdef _WIN32
  timeEndPeriod(1);
#endif
  return 0;
}

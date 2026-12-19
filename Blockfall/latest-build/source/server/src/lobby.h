// Rooms: every room is its own GameServer (arena, round, players, bots).
//   Quick Play joins the public room with the most players (that still has space) or opens a new public room
//   filled with bots. Create opens a private room with a 5-letter code (bots optional). Join enters a room by code
//   (invite links and the CrazyGames "join friend" flow use this). Empty rooms close.
#pragma once
#include <functional>
#include <map>
#include <memory>
#include <random>
#include <string>
#include "game/game_server.h"

namespace bf {

class Lobby {
 public:
  struct Net {
    std::function<void(int, const std::string&)> send;  // connection id, text
    std::function<void(int)> close;
  };
  Lobby(Net net, bool testMode, bool botsEnabled, int botTarget = kBotFillTarget);

  int OnConnect();                                       // returns the connection id
  void OnMessage(int conn, const std::string& text);
  void OnDisconnect(int conn);
  void Tick();                                           // one fixed step for every room

  size_t RoomCount() const { return rooms_.size(); }
  int HumanCount() const;

 private:
  struct Room {
    std::string code;
    bool priv = false;
    std::unique_ptr<GameServer> game;
    std::map<int, int> pidToConn;                        // player id in the room -> connection id
    float emptyFor = 0;
  };
  struct Conn {
    Room* room = nullptr;
    int pid = -1;
  };
  Room* CreateRoom(bool priv, bool bots);
  std::string RoomList() const;          // "rooms" message: public rooms with space, fullest first
  Room* FindQuickRoom();
  std::string NewCode();
  void Reject(int conn, const std::string& why, const std::string& code);

  Net net_;
  bool testMode_;
  bool botsEnabled_;
  int botTarget_;
  int nextConn_ = 1;
  std::map<int, Conn> conns_;
  std::map<std::string, std::unique_ptr<Room>> rooms_;
  std::mt19937 rng_;
};

}  // namespace bf

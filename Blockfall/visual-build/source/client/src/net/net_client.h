// Connection to the room. Two transports with the same interface:
//  - WebSocket to a dedicated server (Emscripten WebSockets API), and
//  - "page" transport for player-hosted rooms: the page (web/shell.html) carries the messages, either to the room
//    running in this browser's own host worker or over WebRTC to another player's browser.
// Messages are queued by the browser callbacks and drained once per frame, so nothing blocks the main loop.
#pragma once
#include <string>
#include <vector>

namespace bf::net {

enum class ConnState { Idle, Connecting, Open, Closed, Error };

class NetClient {
 public:
  void Connect(const std::string& url);   // dedicated server
  void ConnectPage();                       // player-hosted room (the page decides: host here or join by code)
  void Send(const std::string& text);
  void Close();
  // Moves all received messages into out (cleared first).
  void Drain(std::vector<std::string>& out);
  ConnState State() const { return state_; }
  const char* StateName() const;
  int CloseCode() const { return closeCode_; }
  const std::string& CloseReason() const { return closeReason_; }  // set by the page transport
  size_t BytesIn() const { return bytesIn_; }
  size_t BytesOut() const { return bytesOut_; }

  // called from the C callbacks
  void OnOpen() { state_ = ConnState::Open; }
  void OnClose(int code) { state_ = ConnState::Closed; closeCode_ = code; }
  void OnPageClose(int code, const char* reason) { OnClose(code); closeReason_ = reason ? reason : ""; }
  void OnError() { if (state_ != ConnState::Closed) state_ = ConnState::Error; }
  void OnMessage(const char* data, size_t n) { inbox_.emplace_back(data, n); bytesIn_ += n; }

 private:
  int socket_ = 0;
  bool page_ = false;                       // page transport in use
  std::string closeReason_;
  ConnState state_ = ConnState::Idle;
  int closeCode_ = 0;
  std::vector<std::string> inbox_;
  size_t bytesIn_ = 0, bytesOut_ = 0;
};

}  // namespace bf::net

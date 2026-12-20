// Single-threaded HTTP + WebSocket server on Boost.Beast.
// Plain HTTP GET requests serve the static web client; upgrade requests become game connections.
#pragma once
#include <functional>
#include <memory>
#include <string>
#include <unordered_map>
#include <boost/asio.hpp>

namespace bf::net {

class WsSession;

class WsServer {
 public:
  struct Callbacks {
    std::function<int()> onConnect;                               // returns new connection id
    std::function<void(int, const std::string&)> onMessage;
    std::function<void(int)> onDisconnect;
  };

  WsServer(boost::asio::io_context& io, unsigned short port, std::string webRoot, Callbacks cb);
  bool Start();  // false if the port could not be bound

  void Send(int id, const std::string& text);
  void SendShared(int id, const std::shared_ptr<const std::string>& text);
  void Broadcast(const std::string& text);
  void Close(int id);
  size_t ConnectionCount() const { return sessions_.size(); }

  // internal (called by sessions)
  void Register(int id, const std::shared_ptr<WsSession>& s);
  void Unregister(int id);
  const std::string& WebRoot() const { return webRoot_; }
  Callbacks& Cb() { return cb_; }

 private:
  void DoAccept();
  boost::asio::io_context& io_;
  boost::asio::ip::tcp::acceptor acceptor_;
  unsigned short port_;
  std::string webRoot_;
  Callbacks cb_;
  std::unordered_map<int, std::weak_ptr<WsSession>> sessions_;
};

}  // namespace bf::net

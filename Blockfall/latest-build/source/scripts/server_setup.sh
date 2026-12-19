#!/usr/bin/env bash
# Blockfall game server: one-command setup on a fresh Ubuntu machine (made for Oracle Cloud "Always Free",
# works on any Ubuntu 22.04 / 24.04 server, ARM or x86).
#
#   sudo bash server_setup.sh blockfall.duckdns.org
#
# Run it from the folder where blockfall-server-package.tar.gz was unpacked. It:
#   1. installs the compiler (g++, cmake, ninja) and Caddy (web server that gets a free HTTPS certificate)
#   2. compiles blockfall_server for this machine and installs it in /opt/blockfall (with the web game)
#   3. runs it as a system service (starts on boot, restarts if it crashes)
#   4. opens ports 80 + 443 in the machine's firewall (Oracle's Ubuntu images block them by default)
#   5. puts Caddy in front: https://YOUR-DOMAIN/ = the game, wss://YOUR-DOMAIN/ws = the game server
# Running it again (for example with a newer package) updates the server and keeps everything else.
set -euo pipefail

DOMAIN="${1:-}"
if [[ -z "$DOMAIN" ]]; then
  echo "Usage: sudo bash server_setup.sh YOUR-DOMAIN   (for example blockfall.duckdns.org)"
  exit 1
fi
if [[ $EUID -ne 0 ]]; then
  echo "Please run with sudo:  sudo bash server_setup.sh $DOMAIN"
  exit 1
fi
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ ! -f "$SRC/CMakeLists.txt" || ! -d "$SRC/server/src" ]]; then
  echo "ERROR: run this script from the unpacked package folder (CMakeLists.txt and server/ must be next to it)."
  exit 1
fi
step() { echo; echo "==== $* ===="; }

step "1/5 Installing compiler and Caddy (takes a few minutes)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y g++ cmake ninja-build caddy iptables-persistent netfilter-persistent

step "2/5 Compiling the game server for this machine ($(uname -m))"
rm -rf "$SRC/build"
cmake -S "$SRC" -B "$SRC/build" -G Ninja -DCMAKE_BUILD_TYPE=Release -DBF_SERVER_OUT="$SRC/out" >/dev/null
cmake --build "$SRC/build" --target blockfall_server
if [[ ! -x "$SRC/out/blockfall_server" ]]; then
  echo "ERROR: the server did not compile - copy the messages above and send them to me."
  exit 1
fi

step "3/5 Installing the server as a service"
id -u blockfall >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin blockfall
systemctl stop blockfall 2>/dev/null || true
mkdir -p /opt/blockfall
rm -rf /opt/blockfall/web
cp "$SRC/out/blockfall_server" /opt/blockfall/blockfall_server
cp -r "$SRC/web" /opt/blockfall/web
chown -R blockfall:blockfall /opt/blockfall
cat >/etc/systemd/system/blockfall.service <<EOF
[Unit]
Description=Blockfall game server (rooms + bots)
After=network-online.target
Wants=network-online.target

[Service]
User=blockfall
WorkingDirectory=/opt/blockfall
ExecStart=/opt/blockfall/blockfall_server --port 8081 --web /opt/blockfall/web
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now blockfall
sleep 2
systemctl is-active --quiet blockfall || { echo "ERROR: the server did not start:"; journalctl -u blockfall -n 30 --no-pager; exit 1; }

step "4/5 Opening ports 80 and 443 in the firewall"
for port in 80 443; do
  if ! iptables -C INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT 2>/dev/null; then
    iptables -I INPUT 1 -p tcp --dport "$port" -m state --state NEW -j ACCEPT
  fi
done
netfilter-persistent save >/dev/null 2>&1 || true

step "5/5 HTTPS with Caddy for $DOMAIN"
cat >/etc/caddy/Caddyfile <<EOF
$DOMAIN {
	reverse_proxy localhost:8081
}
EOF
systemctl enable caddy >/dev/null 2>&1 || true
systemctl restart caddy
sleep 8

echo
echo "================================================================"
echo " Done. Game server running on this machine."
echo "   Play in a browser:     https://$DOMAIN/"
echo "   Address for CrazyGames: wss://$DOMAIN/ws"
echo
echo " If https://$DOMAIN/ does not open yet: wait a minute (the certificate is being issued),"
echo " and check that ports 80 and 443 are open in the Oracle Security List (guide step 4)."
echo " Server log:  sudo journalctl -u blockfall -f        Caddy log:  sudo journalctl -u caddy -n 50"
echo "================================================================"

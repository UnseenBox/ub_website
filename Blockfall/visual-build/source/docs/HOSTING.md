# Hosting the Blockfall server for free (Oracle Cloud "Always Free")

> **Optional since 2026-12-07 (sixth turn):** the game now runs rooms in the players' own browsers, so it needs
> no server at all. This guide is only for a dedicated server later (rooms that survive the host leaving, no
> connection problems behind strict networks). Then build the zip with `-Server wss://...`.

CrazyGames hosts only the game files. The rooms, bots and game rules run in `blockfall_server`, which has to run
on a machine on the internet. This guide puts it on a free Oracle Cloud machine (free forever, nothing runs on
your PC) with a free address from DuckDNS and a free HTTPS certificate. Cost: $0. Time: about an hour, once.

What you get at the end:
- `https://YOURNAME.duckdns.org/` - the game, playable in any browser (good for testing with friends)
- `wss://YOURNAME.duckdns.org/ws` - the address you build into the CrazyGames upload

Commands in this guide are typed into **PowerShell on your PC** unless it says "on the server".

---

## Step 1 - Create the Oracle Cloud account
1. Go to **https://www.oracle.com/cloud/free/** and click **Start for free**.
2. Fill in the form. Pick a **Home Region** close to your players (for example *Germany Central (Frankfurt)*,
   *France South (Marseille)* or *Spain Central (Madrid)*). It cannot be changed later.
3. Oracle asks for a payment card **only to check that you are a real person** (you may see a small temporary
   authorization that is given back). Stay on the free account and nothing is charged: do **not** click
   "Upgrade to Pay As You Go".
4. Wait for the "your account is ready" e-mail (a few minutes, sometimes longer), then sign in.

## Step 2 - Create the free machine
1. Menu (top left) -> **Compute** -> **Instances** -> **Create instance**.
2. **Name:** `blockfall`.
3. **Image and shape** -> **Edit**:
   - Image: **Change image** -> **Canonical Ubuntu** -> **24.04** -> Select.
   - Shape: **Change shape** -> **Ampere** -> **VM.Standard.A1.Flex**, **1 OCPU**, **6 GB** memory
     (it says "Always Free-eligible"). Select.
   - If creating it later fails with **"Out of capacity"**: use shape **AMD -> VM.Standard.E2.1.Micro**
     instead (also Always Free, smaller, still fine for a start) - or try the Ampere shape again later.
4. **Networking:** keep the defaults (a new virtual cloud network and public subnet) and make sure
   **Assign a public IPv4 address** is on.
5. **Add SSH keys:** choose **Generate a key pair for me** and click **Save private key**. Save the file as
   `C:\Users\<you>\.ssh\blockfall.key` (create the `.ssh` folder if it is missing). Without this file you
   cannot log in to the machine - keep it safe and never share it.
6. Click **Create**. After a minute or two the state turns **Running**. Copy the **Public IP address**
   shown on the instance page (looks like `132.145.xx.xx`).

## Step 3 - Get a free address (DuckDNS)
1. Go to **https://www.duckdns.org/** and sign in (with Google, GitHub, Reddit or another listed account).
2. Under **domains**, type a name (for example `blockfall-game`) and click **add domain**.
3. In the **current ip** box next to it, paste the machine's **Public IP** and click **update ip**.
Your address is now `blockfall-game.duckdns.org` (with your own name). Use it everywhere below instead of
`YOURNAME.duckdns.org`.

## Step 4 - Open the web ports in Oracle's firewall
Oracle blocks everything except SSH by default.
1. On the instance page, under **Primary VNIC**, click the **Subnet** link.
2. Click **Security Lists** -> **Default Security List for ...** -> **Add Ingress Rules**.
3. Fill in: **Source CIDR** `0.0.0.0/0`, **IP Protocol** `TCP`, **Destination Port Range** `80`.
   Click **+ Another Ingress Rule** and add the same with port `443`. Click **Add Ingress Rules**.
(The machine's own firewall is opened by the setup script in step 6.)

## Step 5 - Copy the game server to the machine
On your PC, build the package (only needed once, and again after game updates):
```powershell
powershell -ExecutionPolicy Bypass -File "D:\WebGames\Blockfall\scripts\make_server_package.ps1"
```
It writes `D:\WebGames\Blockfall\dist\server\blockfall-server-package.tar.gz` (about 16 MB).

Make the key file private (Windows' SSH refuses keys that other users can read):
```powershell
icacls "$env:USERPROFILE\.ssh\blockfall.key" /inheritance:r /grant:r "$($env:USERNAME):(R)"
```

Upload the package (replace `PUBLIC-IP` with the machine's IP; type `yes` if it asks about the fingerprint):
```powershell
scp -i "$env:USERPROFILE\.ssh\blockfall.key" "D:\WebGames\Blockfall\dist\server\blockfall-server-package.tar.gz" ubuntu@PUBLIC-IP:~
```

## Step 6 - Install and start the server (one command)
Log in to the machine:
```powershell
ssh -i "$env:USERPROFILE\.ssh\blockfall.key" ubuntu@PUBLIC-IP
```
Now you are **on the server** (the prompt looks like `ubuntu@blockfall:~$`). Paste this, with your own address:
```bash
mkdir -p blockfall && tar -xzf blockfall-server-package.tar.gz -C blockfall && cd blockfall && sudo bash server_setup.sh YOURNAME.duckdns.org
```
It installs everything, compiles the server, starts it as a service (it starts again by itself after a reboot
or a crash) and sets up HTTPS. It takes about 5-10 minutes and ends with **"Done. Game server running"**.
If it stops with an ERROR, copy the last lines and send them to me.

Type `exit` to leave the server. Closing the window does not stop the game server.

## Step 7 - Test it
Open **https://YOURNAME.duckdns.org/** in your browser: the Blockfall menu appears and PLAY puts you in a room.
Send the link to a friend (or open it on your phone): **Browse Rooms** shows your room and they can join.

## Step 8 - Build the CrazyGames upload
```powershell
powershell -ExecutionPolicy Bypass -File "D:\WebGames\Blockfall\scripts\build_crazygames.ps1" -Server wss://YOURNAME.duckdns.org/ws
```
Upload `D:\WebGames\Blockfall\dist\crazygames\blockfall-crazygames.zip` to CrazyGames.

---

## Updating the game later
1. Rebuild on your PC (`play.bat` or `scripts\build_all.bat`), then run `make_server_package.ps1` again.
2. Upload it again (step 5, the `scp` line), log in (step 6) and run:
   ```bash
   rm -rf blockfall && mkdir blockfall && tar -xzf blockfall-server-package.tar.gz -C blockfall && cd blockfall && sudo bash server_setup.sh YOURNAME.duckdns.org
   ```
3. If the network protocol changed, also rebuild and re-upload the CrazyGames zip (step 8): old clients get a
   "the game was updated - reload" message from a newer server.

## Problems
| What you see | What to do |
|---|---|
| "Out of capacity" when creating the machine | Use the VM.Standard.E2.1.Micro shape, or retry the Ampere shape later |
| `scp`/`ssh`: "UNPROTECTED PRIVATE KEY FILE" | Run the `icacls` line in step 5 again |
| `ssh`: "Connection timed out" | Wrong IP, or the machine is not Running yet |
| https://YOURNAME.duckdns.org/ does not open | Wait 1-2 minutes; check step 4 (ports 80 + 443) and that DuckDNS shows the machine's IP; on the server: `sudo journalctl -u caddy -n 50` |
| The page opens but "Joining..." never ends | On the server: `sudo systemctl status blockfall` and `sudo journalctl -u blockfall -n 50` |
| Restart the game server | On the server: `sudo systemctl restart blockfall` |

**Idle machines:** Oracle may stop Always Free machines that are almost idle for 7 days in a row (very low CPU,
network and memory use) - a game server without players can count as idle. If the game stops working, open the
instance page and click **Start**; the server starts by itself. If the **Public IP** changed, paste the new one
into DuckDNS (step 3). Check the instance now and then, especially before your game gets regular players.

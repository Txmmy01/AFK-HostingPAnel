# AFK Hosting

AFK Hosting is a Node.js control-panel foundation intended to run directly on a KVM VPS.

## Stack
- Node.js 20+, Express, HugoAuth / OpenID Connect, SQLite
- systemd process supervision and Caddy HTTPS reverse proxy
- White / light-blue public site and customer dashboard

The web console currently displays panel-generated status messages in read-only mode; it is not a live Minecraft process terminal yet.

## KVM deployment (Ubuntu 22.04/24.04)

Run as a sudo-capable administrator:

```bash
sudo apt update
sudo apt install -y git curl ca-certificates build-essential
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs caddy
sudo adduser --system --group --home /opt/afk-hosting afkhosting
sudo git clone https://github.com/Txmmy01/AFK-HostingPAnel.git /opt/afk-hosting
sudo chown -R afkhosting:afkhosting /opt/afk-hosting
cd /opt/afk-hosting
sudo -u afkhosting npm ci --omit=dev
sudo -u afkhosting mkdir -p /opt/afk-hosting/data
sudo cp .env.example .env
sudo nano .env
```

Set these values in .env:

```env
NODE_ENV=production
PORT=3000
BASE_URL=https://afk-hosting.poisonpulse.de
SESSION_SECRET=REPLACE_WITH_RANDOM_SECRET
DATABASE_PATH=/opt/afk-hosting/data/panel.sqlite
HUGOAUTH_ISSUER=THE_EXACT_ISSUER_FROM_HUGOAUTH
HUGOAUTH_CLIENT_ID=ynyx8xqw
HUGOAUTH_CLIENT_SECRET=YOUR_NEW_CLIENT_SECRET
HUGOAUTH_CALLBACK_URL=https://afk-hosting.poisonpulse.de/auth/callback
ADMIN_SUBJECTS=
HOSTING_EXECUTION_ENABLED=false
SELLMACRO_ENABLED=false
```

Generate SESSION_SECRET using `openssl rand -base64 48`. Keep .env private:

```bash
sudo chown afkhosting:afkhosting /opt/afk-hosting/.env
sudo chmod 600 /opt/afk-hosting/.env
```

## HugoAuth redirect

Register this exact production/live redirect URI:

```text
https://afk-hosting.poisonpulse.de/auth/callback
```

Login starts at `https://afk-hosting.poisonpulse.de/auth/login`. Do not enter the login URL as redirect. Copy the exact issuer URL from HugoAuth and verify its OpenID Connect discovery metadata before production use. Do not assume the screenshot's issuer label is necessarily the correct discovery URL.

## DNS, HTTPS and reverse proxy

Point the DNS A record for `afk-hosting.poisonpulse.de` to the KVM public IPv4. Add AAAA only if IPv6 is configured. Allow inbound TCP 80 and 443. Then run:

```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Caddy obtains and renews HTTPS certificates automatically when DNS and firewall are correct.

## Start the Node.js service

```bash
sudo cp deploy/afk-hosting.service /etc/systemd/system/afk-hosting.service
sudo systemctl daemon-reload
sudo systemctl enable --now afk-hosting
sudo systemctl status afk-hosting
```

Logs: `sudo journalctl -u afk-hosting -f`

Health check: `curl -fsS http://127.0.0.1:3000/health`

## HugoAuth setup
- Client ID visible in the provided control-panel screenshot: `ynyx8xqw`.
- Generate a new client secret in HugoAuth and store it only in `.env`.
- Use the exact provider issuer and register `https://afk-hosting.poisonpulse.de/auth/callback` as live redirect.
- Optional local test redirect: `http://localhost:3000/auth/callback`.

## Current functionality and limits

- HugoAuth login flow (requires valid provider metadata and credentials).
- SQLite user sessions and customer-scoped instance records.
- Read-only panel status console with periodic refresh.
- Admin overview API and responsive light-blue landing/dashboard.

Not yet implemented: actual per-customer process/container provisioning, live child-process console streaming, billing/HugoPay, resource metering, support tools and full admin UI. Instance records are not running Minecraft bots. No shell command endpoint is exposed.

The uploaded bot's `/afk` automation and anti-idle behavior are not enabled. Do not deploy gameplay automation or SellMacro without HugoSMP's explicit written authorization for the exact behavior. Runtime flags remain false.

## Security
- Never collect Microsoft account passwords.
- Never commit `.env` or OAuth secrets.
- Use HTTPS and keep KVM / Node.js dependencies updated.
- Back up `/opt/afk-hosting/data`.
- Restrict SSH, firewall access and administrative accounts.
- Define retention and deletion policies before accepting customer data.
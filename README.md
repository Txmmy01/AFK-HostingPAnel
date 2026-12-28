# AFK Hosting Panel

A Node.js control panel foundation for a HugoSMP community hosting service.

## Included

- Responsive dark dashboard and landing page
- HugoAuth / OpenID Connect login using Authorization Code + PKCE
- SQLite users, instances, sessions and audit events
- Customer instance overview and read-only console log view
- Admin overview API
- Dockerfile and Docker Compose deployment
- Safe-by-default runtime flags for hosting and SellMacro

## Important runtime boundary

This repository does **not** execute Minecraft clients, AFK loops, SellMacro actions, shell commands or arbitrary user code. The hosting runtime is intentionally locked until HugoSMP has explicitly approved the exact client behavior and hosting model. A website registration or OAuth integration is not, by itself, permission to automate gameplay.

Do not turn on `HOSTING_EXECUTION_ENABLED` or `SELLMACRO_ENABLED` until you have written approval and have implemented server-side safeguards, resource isolation, abuse controls and a clear account revocation flow.

## Requirements

- Node.js 20+
- npm
- Docker + Docker Compose (optional)

## Local setup

1. Copy `.env.example` to `.env`.
2. Set a long random `SESSION_SECRET`.
3. Configure the exact HugoAuth OIDC issuer, client ID, client secret and callback URL provided by HugoSMP.
4. Register the callback URL in HugoAuth: `https://YOUR-DOMAIN/auth/callback`.
5. Add your HugoAuth subject ID to `ADMIN_SUBJECTS` if you need admin access.
6. Install and start:

```bash
npm install
npm run check
npm start
```

Open `http://localhost:3000`.

The HugoAuth issuer shown in the server's control panel must be checked against the provider's OpenID Connect discovery document. Do not assume the displayed OAuth URL is automatically the OIDC issuer URL.

## Docker deployment

```bash
cp .env.example .env
# Edit .env before starting
docker compose up -d --build
docker compose logs -f panel
```

Put the service behind HTTPS using a reverse proxy such as Caddy or Nginx. Keep `.env` out of Git and restrict access to the host and Docker socket.

## Current API

- `GET /health` — health check
- `GET /api/me` — signed-in user
- `GET /api/instances` — user's instances
- `POST /api/instances` — create an instance record
- `GET /api/console/:id` — safe status/log view
- `GET /api/admin/overview` — admin-only aggregate overview

## Current limitations

This is the first deployable foundation, not a finished paid hosting platform. HugoPay billing, live container provisioning, resource metering, real-time log streaming, account-link/revocation workflows, support tickets and a full admin UI still need implementation and testing. Prices and the 500,000-per-month target are not represented as guaranteed earnings.

## Security notes

- Never ask customers for Microsoft passwords.
- Use only the official HugoAuth / Microsoft authorization flow.
- Keep OAuth client secrets and session secrets in environment variables.
- Use HTTPS in production.
- Back up the SQLite volume and restrict database file access.
- Add a documented retention/deletion policy before accepting real customers.
- Review applicable privacy, consumer and tax requirements before launch.

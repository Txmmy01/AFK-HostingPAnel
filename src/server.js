require("dotenv").config();
const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { Issuer, generators } = require("openid-client");

if (process.env.NODE_ENV === "production" && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error("SESSION_SECRET muss in Produktion gesetzt sein und mindestens 32 Zeichen enthalten.");
}

const app = express();
const port = Number(process.env.PORT || 3000);
const baseUrl = process.env.BASE_URL || `http://localhost:${port}`;
const dataDir = path.resolve(path.dirname(process.env.DATABASE_PATH || "./data/panel.sqlite"));
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(process.env.DATABASE_PATH || "./data/panel.sqlite");
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, subject TEXT UNIQUE NOT NULL, username TEXT NOT NULL,
    avatar TEXT, role TEXT NOT NULL DEFAULT 'customer', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS instances (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'Starter', status TEXT NOT NULL DEFAULT 'stopped',
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, event TEXT NOT NULL, created_at TEXT NOT NULL
  );
`);

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
  fontSrc: ["'self'", "https://fonts.gstatic.com"], scriptSrc: ["'self'"],
  imgSrc: ["'self'", "data:", "https:"], connectSrc: ["'self'"]
}}}));
app.use(express.urlencoded({ extended: false, limit: "20kb" }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "../public")));
app.use(session({
  store: new SQLiteStore({ db: "sessions.sqlite", dir: dataDir }),
  secret: process.env.SESSION_SECRET || "local-development-secret-change-before-deploy",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 1000 * 60 * 60 * 12 }
}));
app.use("/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));

let oidcClient;
async function getOidcClient() {
  if (oidcClient) return oidcClient;
  const issuerUrl = process.env.HUGOAUTH_ISSUER;
  if (!issuerUrl || !process.env.HUGOAUTH_CLIENT_ID || !process.env.HUGOAUTH_CLIENT_SECRET) {
    throw new Error("HugoAuth ist noch nicht konfiguriert. Bitte .env vervollständigen.");
  }
  const issuer = await Issuer.discover(issuerUrl);
  oidcClient = new issuer.Client({
    client_id: process.env.HUGOAUTH_CLIENT_ID,
    client_secret: process.env.HUGOAUTH_CLIENT_SECRET,
    redirect_uris: [process.env.HUGOAUTH_CALLBACK_URL || `${baseUrl}/auth/callback`],
    response_types: ["code"]
  });
  return oidcClient;
}
function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: "Bitte zuerst mit HugoAuth anmelden." });
  next();
}
function audit(userId, event) {
  db.prepare("INSERT INTO audit_log (user_id,event,created_at) VALUES (?,?,?)").run(userId || null, event, new Date().toISOString());
}

app.get("/auth/login", async (req, res, next) => {
  try {
    const client = await getOidcClient();
    const nonce = generators.nonce();
    const state = generators.state();
    const verifier = generators.codeVerifier();
    req.session.oidc = { nonce, state, verifier };
    const url = client.authorizationUrl({
      scope: "openid profile", response_type: "code", redirect_uri: process.env.HUGOAUTH_CALLBACK_URL || `${baseUrl}/auth/callback`,
      nonce, state, code_challenge: generators.codeChallenge(verifier), code_challenge_method: "S256"
    });
    res.redirect(url);
  } catch (error) { next(error); }
});

app.get("/auth/callback", async (req, res, next) => {
  try {
    const client = await getOidcClient();
    if (!req.session.oidc || req.query.state !== req.session.oidc.state) return res.status(400).send("Ungültiger OAuth-Status.");
    const params = client.callbackParams(req);
    const tokenSet = await client.callback(process.env.HUGOAUTH_CALLBACK_URL || `${baseUrl}/auth/callback`, params, {
      nonce: req.session.oidc.nonce, state: req.session.oidc.state, code_verifier: req.session.oidc.verifier
    });
    const claims = tokenSet.claims();
    if (!claims.sub) return res.status(401).send("HugoAuth hat keine Benutzerkennung geliefert.");
    const username = String(claims.preferred_username || claims.name || "HugoSMP-Spieler").slice(0, 64);
    const id = crypto.randomUUID();
    const role = (process.env.ADMIN_SUBJECTS || "").split(",").map(x => x.trim()).includes(claims.sub) ? "admin" : "customer";
    db.prepare(`INSERT INTO users (id,subject,username,avatar,role,created_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(subject) DO UPDATE SET username=excluded.username, avatar=excluded.avatar`)
      .run(id, claims.sub, username, claims.picture || null, role, new Date().toISOString());
    const user = db.prepare("SELECT * FROM users WHERE subject=?").get(claims.sub);
    req.session.regenerate(err => {
      if (err) return next(err);
      req.session.user = { id: user.id, username: user.username, avatar: user.avatar, role: user.role };
      audit(user.id, "login");
      res.redirect("/app");
    });
  } catch (error) { next(error); }
});

app.post("/auth/logout", (req, res) => req.session.destroy(() => res.redirect("/")));
app.get("/api/me", requireAuth, (req, res) => res.json({ user: req.session.user }));
app.get("/api/instances", requireAuth, (req, res) => {
  const rows = db.prepare("SELECT id,name,plan,status,created_at FROM instances WHERE user_id=? ORDER BY created_at DESC").all(req.session.user.id);
  res.json({ instances: rows, executionEnabled: process.env.HOSTING_EXECUTION_ENABLED === "true" });
});
app.post("/api/instances", requireAuth, (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 32);
  if (!name) return res.status(400).json({ error: "Bitte einen Namen angeben." });
  const count = db.prepare("SELECT COUNT(*) AS n FROM instances WHERE user_id=?").get(req.session.user.id).n;
  if (count >= 3) return res.status(400).json({ error: "Im Testbetrieb sind maximal 3 Instanzen möglich." });
  const id = crypto.randomUUID();
  db.prepare("INSERT INTO instances (id,user_id,name,plan,status,created_at) VALUES (?,?,?,?,?,?)")
    .run(id, req.session.user.id, name, "Starter", "stopped", new Date().toISOString());
  audit(req.session.user.id, "instance_created");
  res.status(201).json({ id, name, plan: "Starter", status: "stopped" });
});
app.get("/api/console/:id", requireAuth, (req, res) => {
  const instance = db.prepare("SELECT id,name,status FROM instances WHERE id=? AND user_id=?").get(req.params.id, req.session.user.id);
  if (!instance) return res.status(404).json({ error: "Instanz nicht gefunden." });
  res.json({ lines: [
    { time: new Date().toISOString(), level: "INFO", text: `Panel verbunden: ${instance.name}` },
    { time: new Date().toISOString(), level: "WARN", text: "Bot-Ausführung ist deaktiviert, bis eine Freigabe von HugoSMP hinterlegt wurde." }
  ]});
});
app.get("/api/admin/overview", requireAuth, (req, res) => {
  if (req.session.user.role !== "admin") return res.sendStatus(403);
  res.json({
    users: db.prepare("SELECT COUNT(*) n FROM users").get().n,
    instances: db.prepare("SELECT COUNT(*) n FROM instances").get().n,
    running: db.prepare("SELECT COUNT(*) n FROM instances WHERE status='running'").get().n,
    recent: db.prepare("SELECT event,created_at FROM audit_log ORDER BY id DESC LIMIT 12").all()
  });
});
app.get("/app", (req, res) => req.session.user ? res.sendFile(path.join(__dirname, "../public/app.html")) : res.redirect("/"));
app.get("/health", (_req, res) => res.json({ ok: true, service: "afk-hosting-panel" }));
app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).send("Interner Fehler. Bitte Server-Logs prüfen.");
});
app.listen(port, () => console.log(`AFK Hosting Panel listening on :${port}`));

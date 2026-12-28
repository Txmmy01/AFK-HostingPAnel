# AFK Hosting

**AFK Hosting** ist ein Node.js-Control-Panel für einen eigenen KVM-Server. Das Projekt verwendet ein helles, ruhiges Design in Weiß und Hellblau.

> **Projektstatus: Grundgerüst vorhanden – noch kein fertiger Hosting-Dienst.**
> Die Website, das Kunden-Dashboard, HugoAuth-OIDC-Grundintegration, SQLite-Konten/Instanzdatensätze, eine Panel-Status-Konsole sowie KVM-Deployment-Dateien sind angelegt. Echte Bot-Prozesse, Container-Provisionierung, Live-Prozesslogs, Abrechnung und SellMacro sind nicht fertig und nicht aktiviert.

---

## 1. Projekt und Adressen

| Zweck | Wert |
|---|---|
| Produktname | AFK Hosting |
| Produktionsdomain | https://afk-hosting.poisonpulse.de |
| Login starten | https://afk-hosting.poisonpulse.de/auth/login |
| HugoAuth Callback (Live) | https://afk-hosting.poisonpulse.de/auth/callback |
| Lokaler Callback (Test) | http://localhost:3000/auth/callback |
| Panel-Port intern | 3000 |
| Laufzeit | Node.js 22 empfohlen |
| Datenbank | SQLite |
| Zielsystem | Eigener KVM-VPS, Ubuntu 22.04/24.04 |

## 2. HugoAuth einrichten

Im HugoAuth-Websites-Bereich die Website auswählen und diese Redirect-Adressen registrieren:

**Live / Produktion**
```text
https://afk-hosting.poisonpulse.de/auth/callback
```

**Zum Testen / lokal**
```text
http://localhost:3000/auth/callback
```

Die Redirect-URL muss exakt mit `HUGOAUTH_CALLBACK_URL` übereinstimmen. Als Redirect wird die Callback-Adresse eingetragen, nicht `/auth/login`.

Die Client-ID aus dem bereitgestellten Screenshot lautet `ynyx8xqw`. Ein neues Client-Secret in HugoAuth erzeugen und ausschließlich als Umgebungsvariable auf dem KVM speichern. Niemals das Secret in GitHub committen oder öffentlich teilen.

**Issuer prüfen:** Der Screenshot zeigt `https://www.hugosmp.net/oauth` im Feld „Aussteller“. Vor dem Produktivbetrieb muss geprüft werden, ob dies tatsächlich die OpenID-Connect-Issuer-Basis ist und ob dort die Discovery-Metadaten unter `/.well-known/openid-configuration` abrufbar sind. Falls HugoSMP eine andere Issuer-URL dokumentiert, genau diese verwenden. Nicht raten.

## 3. DNS und HTTPS

Beim DNS-Anbieter für `afk-hosting.poisonpulse.de` einen A-Record auf die öffentliche IPv4-Adresse des KVM setzen. Einen AAAA-Record nur anlegen, wenn IPv6 auf dem KVM korrekt eingerichtet ist.

Firewall:
- SSH nur für benötigte Administratoren erlauben.
- TCP 80 und 443 für Caddy freigeben.
- Port 3000 nicht öffentlich freigeben; Node.js lauscht hinter dem Reverse Proxy.

Die Datei `deploy/Caddyfile` enthält den Reverse Proxy auf `127.0.0.1:3000`. Caddy kann das TLS-Zertifikat automatisch beziehen und erneuern, sobald DNS und Firewall stimmen.

## 4. KVM-Installation (Ubuntu 22.04/24.04)

Als Administrator mit sudo-Rechten ausführen:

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

Wenn das Repository bereits geklont wurde, vor einem Update zuerst ein Backup der Datenbank und der Konfiguration erstellen. Danach im Projektverzeichnis:

```bash
sudo git pull
sudo -u afkhosting npm ci --omit=dev
```

## 5. Umgebungsvariablen (.env)

Die Datei liegt unter `/opt/afk-hosting/.env`. Beispiel für Produktion:

```env
NODE_ENV=production
PORT=3000
BASE_URL=https://afk-hosting.poisonpulse.de

SESSION_SECRET=HIER_EIN_LANGES_ZUFAELLIGES_SECRET
DATABASE_PATH=/opt/afk-hosting/data/panel.sqlite

HUGOAUTH_ISSUER=EXAKTE_ISSUER_URL_VON_HUGOSMP
HUGOAUTH_CLIENT_ID=ynyx8xqw
HUGOAUTH_CLIENT_SECRET=DEIN_NEUES_HUGOAUTH_SECRET
HUGOAUTH_CALLBACK_URL=https://afk-hosting.poisonpulse.de/auth/callback

ADMIN_SUBJECTS=

HOSTING_EXECUTION_ENABLED=false
SELLMACRO_ENABLED=false
```

Session-Secret erzeugen und Datei schützen:

```bash
openssl rand -base64 48
sudo chown afkhosting:afkhosting /opt/afk-hosting/.env
sudo chmod 600 /opt/afk-hosting/.env
```

In `ADMIN_SUBJECTS` können später ausdrücklich freigegebene HugoAuth-Subject-IDs eingetragen werden, kommasepariert. Keine E-Mail-Adresse eintragen, sofern der Code eine Subject-ID erwartet.

## 6. Caddy und systemd aktivieren

Caddy-Konfiguration installieren und prüfen:

```bash
sudo cp /opt/afk-hosting/deploy/Caddyfile /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
```

Node.js-Service einrichten:

```bash
sudo cp /opt/afk-hosting/deploy/afk-hosting.service /etc/systemd/system/afk-hosting.service
sudo systemctl daemon-reload
sudo systemctl enable --now afk-hosting
sudo systemctl status afk-hosting
```

Logs ansehen:

```bash
sudo journalctl -u afk-hosting -f
```

Lokaler Health-Check:

```bash
curl -fsS http://127.0.0.1:3000/health
```

Wenn der Dienst nicht startet, zuerst `journalctl` prüfen. Häufige Ursachen sind fehlende .env-Werte, falsche Issuer-Metadaten, fehlende Dateirechte oder ein nicht verfügbarer Port.

## 7. Bedienung und vorhandene Funktionen

### Öffentliche Website
- AFK Hosting Branding.
- Weißes und hellblaues responsives Layout.
- Einstieg zum HugoAuth-Login.
- Funktionsübersicht.

### Kundenbereich
- HugoAuth-Login-Grundintegration.
- Sitzungen mit SQLite-Session-Store.
- Benutzerbezogene Instanzdatensätze.
- Bis zu drei Test-Instanzdatensätze pro Benutzer.
- Übersicht der Instanzen.
- Abmelden.

### Web-Konsole
- Auswahl einer Instanz.
- Panel-generierte Statusmeldungen.
- Aktualisierung alle zehn Sekunden.
- Nur-Lese-Ansicht.

**Wichtig:** Die aktuelle Konsole ist noch keine echte Minecraft- oder Node-Prozesskonsole. Es werden derzeit Statusmeldungen aus dem Panel angezeigt, keine Live-Ausgabe eines gestarteten Bots.

### API-Routen
| Route | Zweck |
|---|---|
| `GET /health` | Health-Check |
| `GET /auth/login` | HugoAuth-Anmeldung beginnen |
| `GET /auth/callback` | OAuth-Callback |
| `POST /auth/logout` | Sitzung beenden |
| `GET /api/me` | Aktueller Benutzer |
| `GET /api/instances` | Eigene Instanzen auflisten |
| `POST /api/instances` | Instanzdatensatz anlegen |
| `GET /api/console/:id` | Panel-Statusmeldungen abrufen |
| `GET /api/admin/overview` | Admin-Übersicht |

## 8. Noch nicht fertig

Die folgenden Bestandteile sind **nicht** als fertige Funktionen vorhanden:

- Tatsächliche Mineflayer-Bot-Prozessstarts und -Stops.
- Isolierte Container pro Kunde und Ressourcenlimits.
- Echte Live-Konsole mit Prozess-Logs und kontrollierter Eingabe.
- Automatische Neustarts, CPU-/RAM-Messung und Laufzeitabrechnung.
- HugoPay, Guthaben, Tarife und Zahlungsbuchungen.
- Admin-Oberfläche für Kunden, Instanzen, Support und Abrechnung.
- Microsoft-Token-Verknüpfung, sichere verschlüsselte Speicherung und Widerruf/Löschung.
- Vollständige Produktions- und Lasttests.

Die vorhandenen Instanzen sind aktuell Datenbankeinträge, keine laufenden Bot-Instanzen. Es gibt bewusst keinen beliebigen Shell-Befehl-Endpunkt.

## 9. Bot, AFK-Regeln und SellMacro

Die mitgelieferte Mineflayer-Automatisierung ist nicht als Hosting-Runtime aktiviert. AFK-Umgehung, zufällige Anti-Idle-Bewegungen und `/afk`-Automatisierung dürfen nicht zur Umgehung der HugoSMP-Regeln eingesetzt werden. Solche Funktionen werden nicht eingebaut oder freigeschaltet, solange HugoSMP sie nicht ausdrücklich schriftlich für den konkreten Einsatz genehmigt hat.

`HOSTING_EXECUTION_ENABLED=false` und `SELLMACRO_ENABLED=false` bleiben deshalb standardmäßig deaktiviert. Eine Freigabe durch den Website-/OAuth-Zugang allein ist keine Erlaubnis zur Spielautomatisierung.

## 10. Datenschutz und Sicherheit

- Niemals Microsoft-Passwörter von Kunden abfragen.
- Ausschließlich den offiziellen OAuth-/Device-Code-Ablauf des jeweiligen Anbieters nutzen.
- OAuth-Secrets und Session-Secrets nur in geschützten Umgebungsvariablen speichern.
- `.env`, Datenbankdateien und Token niemals in Git committen.
- HTTPS erzwingen und Betriebssystem, Node.js sowie Abhängigkeiten aktuell halten.
- Datenbank regelmäßig sichern und Zugriffsrechte begrenzen.
- Vor Kundenbetrieb eine verständliche Datenschutzerklärung, Löschfristen, Widerruf und Supportprozess bereitstellen.
- Serverzugriff, SSH und Firewall auf notwendige Administratoren beschränken.
- Vor einem öffentlichen Start Sicherheits-, Datenschutz-, Verbraucher- und Steuerpflichten prüfen.

## 11. Prüfung vor öffentlichem Start

- [ ] DNS zeigt auf die richtige KVM-IP.
- [ ] HTTPS-Zertifikat wird korrekt ausgeliefert.
- [ ] HugoAuth Live-Redirect ist exakt registriert.
- [ ] OIDC-Issuer und Discovery-Metadaten sind verifiziert.
- [ ] Login, Callback, Logout und Session-Ablauf getestet.
- [ ] .env ist nicht öffentlich und hat restriktive Dateirechte.
- [ ] Port 3000 ist nur lokal erreichbar.
- [ ] Backups und Wiederherstellung wurden getestet.
- [ ] Admin-Zugänge und Löschprozess geprüft.
- [ ] Bot-Runtime bleibt bis zur ausdrücklichen Regel-Freigabe deaktiviert.

---

**GitHub:** https://github.com/Txmmy01/AFK-HostingPAnel  
**Domain:** https://afk-hosting.poisonpulse.de  
**Status:** Dokumentation und KVM-Grundkonfiguration vorbereitet; kein fertig produktionsreifer Hostingdienst.

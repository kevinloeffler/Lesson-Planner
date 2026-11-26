# Lektionsplanung in 6 Schritten

Interaktive Web-App, die den 6-Schritte-Prozess zur Unterrichtsplanung
(Philipp Mannhard, CC BY 4.0) Schritt für Schritt begleitet:

1. **Thema**: Thema benennen, Fach, Stufe, Datum, Dauer
2. **Brainstorming**: Post-it-Wand: schnell notieren (mit Timer), danach recherchieren
3. **Selektion**: Post-its auf 2–3 Hauptthemen mit je 3–5 Unterthemen ziehen
4. **Grobziel**: «Am Ende der Lektion können …» mit Verbliste und Checkliste
5. **Zeitstrahl**: Blöcke ziehen, Reihenfolge und Dauer direkt am Balken anpassen
6. **Übertragen**: Unterrichtsplanung als Tabelle mit frei konfigurierbaren Spalten,
   Drucken/PDF und Überprüfung anhand der drei Hauptkriterien

## Stack

SvelteKit 3 · Svelte 5 (runes) · Tailwind 4 · Drizzle (1.0 beta, `node:sqlite`) · better-auth (E-Mail/Passwort)

Eine Lektion wird als ein JSON-Dokument in der Tabelle `lesson` gespeichert
(`src/lib/lesson/types.ts` beschreibt die Struktur). Der Editor speichert
automatisch (debounced `PUT /api/lessons/:id`).

## Entwicklung

```sh
cp .env.example .env            # DATABASE_URL, ORIGIN, BETTER_AUTH_SECRET setzen
npm install                     # .npmrc setzt legacy-peer-deps (better-auth ↔ drizzle beta)
npm run dev -- --port 5180      # Port muss zu ORIGIN passen (Passkeys)
```

### Mit Docker

```sh
docker compose up               # Vite mit Hot Reload auf http://localhost:5180
DEV_PORT=5190 docker compose up # anderer Port (ORIGIN passt sich an)
```

Die Dev-Datenbank liegt im Volume `dev-data`, die Linux-`node_modules` im Volume `node_modules`.

### Datenbank-Schema ändern

1. `src/lib/server/db/schema.ts` (bzw. `auth.schema.ts`) anpassen
2. `npx svelte-kit sync && npm run db:generate -- --name <beschreibung>` erzeugt eine SQL-Migration in `drizzle/`
3. Beim nächsten Serverstart (dev und Container) werden offene Migrationen automatisch angewendet
   (`init`-Hook in `src/hooks.server.ts`).

> `auth.schema.ts` ist von Hand geschrieben, weil `npm run auth:schema` die
> virtuellen SvelteKit-Module nicht auflösen kann.

## Produktion (Portainer)

- `Dockerfile` baut ein schlankes Image: adapter-node bündelt alle Abhängigkeiten
  nach `build/`, das Runtime-Image enthält nur `build/` und `drizzle/`.
  Läuft als User `node` auf Port 3000, Daten in `/data/planner.db` (Volume).
- `.github/workflows/docker.yml` baut bei jedem Push auf `main` (und Tags `v*`)
  `ghcr.io/<owner>/lesson-planner:latest` und pusht es in die GitHub Container Registry.
- `deploy/portainer-stack.yml` ist der Stack für Portainer (Traefik, Domain
  `planner.a.kevinloeffler.ch`). In der Stack-Umgebung `BETTER_AUTH_SECRET` setzen,
  z. B. mit `openssl rand -base64 32`.
- Das erste Konto, das sich registriert, wird Admin. Danach ist die
  Registrierung geschlossen, bis ein Admin sie öffnet.
- Backup: das Volume `planner-data` (SQLite im WAL-Modus; für ein konsistentes
  Backup den Container kurz stoppen oder `sqlite3 planner.db ".backup …"` verwenden).

## Konten und Anmeldung

- **E-Mail + Passwort** und **Passkeys** (better-auth `admin`- und `@better-auth/passkey`-Plugin).
- **Rollen:** `admin` und `user`. Admins verwalten unter `/admin` alle Konten:
  erstellen, Rolle ändern, Passwort setzen, sperren (meldet sofort ab), löschen
  (inkl. Lektionen). Das eigene Konto lässt sich dort nicht herabstufen, sperren oder löschen.
- **Registrierung:** Standardmässig geschlossen; Admins schalten die
  Selbst-Registrierung unter `/admin` ein oder aus (Tabelle `app_setting`).
  Das allererste Konto darf sich immer registrieren und wird Admin.
- **Passkeys** werden in den Einstellungen hinzugefügt. Sie funktionieren nur,
  wenn die App unter genau der Adresse in `ORIGIN` läuft (Relying Party = Hostname),
  lokal also `ORIGIN="http://localhost:5180"` passend zum Dev-Server-Port,
  in Produktion `https://planner.a.kevinloeffler.ch`.

## KI (optional)

Alle KI-Anfragen laufen über `POST /api/ai` auf dem Server (`src/lib/server/ai.ts`);
API-Keys werden nie an den Browser ausgeliefert. Welches Modell verwendet wird:

1. **Eigener Key:** Hat jemand unter **Einstellungen** einen eigenen
   OpenAI-kompatiblen Endpunkt (OpenAI, OpenRouter, Mistral, Ollama …) hinterlegt,
   wird dieser verwendet, ohne Limits.
2. **Schul-KI:** Sonst das globale Modell, das Admins unter `/admin` einrichten
   (Endpunkt, Modell, Key, ein/aus, «Verbindung testen»). Limits:
   - Anfragen pro Person und Tag (pro Person überschreibbar)
   - Anfragen pro Person und Minute
   - Anfragen pro Tag insgesamt
   Tageslimits beginnen um Mitternacht (Europe/Zurich) neu; fehlgeschlagene
   Anfragen zählen nur fürs Minutenlimit. Admins können die Schul-KI pro Konto sperren.
3. Sonst sind die KI-Funktionen ausgeblendet.

Beide Einstellungen haben einen optionalen **Reasoning-Effort** (none … high). Ist er
gesetzt, wird `reasoning_effort` mitgeschickt und `temperature` weggelassen, weil
Reasoning-Modelle eine eigene Temperatur ablehnen. «Standard» schickt nichts davon mit.

Jede Anfrage wird in `ai_request` protokolliert (Limits, Nutzungsanzeige;
Einträge älter als 60 Tage werden laufend gelöscht).

Hinweis für den Betrieb: Weil der Server die angegebenen URLs aufruft, sollte
die App nur für vertrauenswürdige Benutzer offen sein oder die erlaubten Hosts
einschränken (SSRF). Die API-Keys werden im Klartext in SQLite gespeichert.

### Test-Konto (nur lokale Entwicklung)

Beim Entwickeln wurde in `local.db` ein Test-Konto mit Admin-Rechten angelegt:
`test@example.com` / `testtest123`, mit einer Beispiel-Lektion «Wasserkreislauf».

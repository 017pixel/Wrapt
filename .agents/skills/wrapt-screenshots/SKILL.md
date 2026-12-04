---
name: wrapt-screenshots
description: Aktualisiert alle öffentlichen Wrapt-Screenshots aus einer isolierten Demo-Instanz mit Dummy-Daten: Landingpage, Dokumentationsseite, README und Social Preview. Verwende den Skill bei „Screenshots aktualisieren“, „neue Screenshots“, „Bilder erneuern“, nach UI- oder Versionsänderungen oder wenn eine Aufnahme veraltet wirkt. Die laufende Workbench und persönliche Daten bleiben unberührt.
---

# Wrapt-Screenshots aktualisieren

Ein Ablauf für alle öffentlichen Screenshots. Die Bilder entstehen immer aus
einer **isolierten Demo-Instanz** mit erfundenen Daten und dem aktuellen
Arbeitsstand. Niemals die laufende Workbench, persönliche Konten, echte
Hostnamen, E-Mails oder Projektinhalte für Aufnahmen verwenden.

## Ein Befehl

```bash
bash scripts/update-screenshots.sh
```

Das Skript erledigt den kompletten Ablauf:

1. baut den aktuellen Stand in einen temporären Web-Build,
2. startet die Fixture auf Port 3410 mit frischen Dummy-Daten,
3. nimmt die acht Landingpage-Motive auf,
4. nimmt die verwendeten Doku- und README-Motive auf,
5. leitet den README-Hero aus dem Doku-Dashboard ab,
6. erzeugt die Social Preview,
7. baut Doku und Landingpage,
8. beendet die Fixture wieder.

Es fasst weder `apps/web/dist` noch die laufende Workbench an und committet
nichts. Vor dem Start müssen die Ports `3410..3540` frei sein; das Startskript
prüft das selbst.

## Was der Skill pflegt

| Fläche | Dateien | Format |
| --- | --- | --- |
| Landingpage | `Landing Page/assets/wrapt-dashboard.png`, `wrapt-terminal.png`, `wrapt-plugins.png`, `wrapt-themes.png`, `wrapt-usage.png`, `wrapt-notes.png`, `wrapt-mobil.png`, `wrapt-mobil-notizen.png` | Desktop 1440 × 900, Mobil 390 × 844 |
| Dokumentation | `docs-webseite/assets/01-dashboard.png`, `07-terminal.png`, `08-usage.png`, `12-plugins.png`, `wrapt-mobil.png`, `wrapt-mobil-notizen.png` | Desktop 1728 × 1117, Mobil 390 × 844 |
| README | `docs-webseite/assets/readme-dashboard.png` (abgeleitet aus `01-dashboard.png`), `docs-webseite/assets/07-terminal.png` | wie Doku |
| Social Preview | `.github/social-preview.png` | 1280 × 640 |

Die README bindet dieselben Dateien unter `docs-webseite/assets/` ein. Es gibt
keine zweite gepflegte Kopie.

Nicht automatisch erneuert:

- `04-t3-code.png`, `05-code-server.png`, `06-gallery.png`, `09-settings.png`,
  `13-plugin-creator.png` sind aktuell nicht in Doku oder README eingebunden.
  Nur auf ausdrücklichen Wunsch und nur mit einer isolierten T3-/code-server-
  Instanz aufnehmen.
- `10-hermes-chat.png` und `docs/screenshots/11-hermes-system.png` bleiben
  manuell. Hermes kann Host- und Sitzungsdaten anzeigen.
- `docs/screenshots/11-hermes-system.png` ist nur eine Kompatibilitätsdatei.

## Ablauf im Detail

### 1. Ports und temporären Build prüfen

```bash
ss -ltn | grep -E ':(34[1-9][0-9]|35[0-3][0-9]|3540)\b' || true
WRAPT_E2E_WEB_OUT_DIR=/tmp/opencode/wrapt-screenshots-web pnpm build
```

Der Web-Build landet im Temp-Ordner. `apps/web/dist` bleibt unangetastet.
Die Fixture zeigt die Version aus dem Build in der Statusleiste. Nach einem
Versions-Bump deshalb immer neu bauen und die Fixture mit `--reset` starten.

### 2. Fixture starten

```bash
WRAPT_SCREENSHOT_ROOT=/tmp/opencode/wrapt-screenshots-all \
WRAPT_SCREENSHOT_WEB_DIST=/tmp/opencode/wrapt-screenshots-web \
  node scripts/start-screenshot-server.mjs --reset
curl -s http://127.0.0.1:3410/api/v1/health
```

Die Fixture legt eigene Config, SQLite, Dummy-Projekte, Konten und Notizen an.
Sie nutzt ausschließlich neutrale Werte wie `demo-server`, `demo@example.com`
und `demo`. Ports: App 3410, T3 3411, OpenCode Web 3412, CodexBar-Ersatz 3530.

### 3. Landingpage aufnehmen

```bash
node scripts/capture-landing-screenshots.mjs landing
```

Das Skript nutzt Playwright mit `deviceScaleFactor: 2`, dunklem Farbschema,
der Identität `screenshot@example.com` und ersetzt den Hostnamen per
Route-Interception durch `demo-server`. Auf Linux skaliert
`scripts/lib/screenshot-scale.mjs` die Bilder mit Pillow auf die Zielgröße.

### 4. Doku und README aufnehmen

```bash
WRAPT_SCREENSHOT_OUT_DIR="$PWD/docs-webseite/assets" \
WRAPT_SCREENSHOT_VIEWPORT="1728x1117" \
  node scripts/capture-landing-screenshots.mjs \
  docs-dashboard docs-terminal docs-usage docs-plugins docs-mobile docs-mobil-notizen
```

Nur die tatsächlich eingebundenen Motive aufnehmen. Die Doku-Gruppe enthält
weitere Altmotive; sie werden nur bei Bedarf einzeln aufgerufen.

### 5. README-Hero und Social Preview

```bash
python3 scripts/derive-readme-hero.py
node scripts/capture-social-preview.mjs
```

Der README-Hero entfernt Seitenleiste (256 px) und Statusleiste (60 px) aus
`01-dashboard.png`. Die Social Preview nutzt Porträt und README-Hero und wird
mit Pillow auf 1280 × 640 skaliert.

Wichtig für die README: Das Porträt steht **unter** der `# Wrapt`-Überschrift.
Steht es davor, zieht die GitHub-Rahmenlinie der Überschrift quer durch das
Gesicht. Diese Reihenfolge nicht wieder ändern.

### 6. Doku und Landingpage bauen

```bash
node docs-webseite/build.mjs
(
  cd "Landing Page"
  node build.mjs
)
```

Der Landingpage-Build bündelt die Doku unter `/doku`. `dist/` nicht direkt
bearbeiten.

### 7. Visuell prüfen

Jedes erzeugte Bild ansehen und gegen diese Punkte prüfen:

- dunkle Wrapt-Oberfläche, keine hellen oder lila Flächen,
- Dummy-Daten sichtbar, keine leeren Zustände, Spinner oder Fehlerkarten,
- kein echter Hostname, keine echte E-Mail, kein `Benjamin`, kein `/Users/`,
  kein `/home/bbecker`, keine Tokens, keine persönlichen Sitzungen,
- Statusleiste zeigt die aktuelle Version,
- keine Einführungsdialoge oder Seitentipps in den Aufnahmen,
- nichts abgeschnitten, keine sichtbaren Scrollbars,
- Desktop 1440 × 900 (Landingpage) bzw. 1728 × 1117 (Doku),
  Mobil 390 × 844.

Zusätzlich die Landingpage und die Doku lokal über einen freien Port prüfen:
alle Bilder laden, Layout intakt, kein horizontales Scrollen. Dafür den
T3-Code-Browser verwenden. Danach den eigenen Server wieder beenden.

### 8. Aufräumen

```bash
WRAPT_SCREENSHOT_ROOT=/tmp/opencode/wrapt-screenshots-all \
  node scripts/start-screenshot-server.mjs --stop
```

Nur die eigene Fixture beenden. Keine Neustart-Skripte, keinen `systemctl`,
keine laufenden Nutzerdienste und keine fremden Devserver anfassen.

## Dummy-Daten

| Datei | Inhalt |
| --- | --- |
| `scripts/start-screenshot-server.mjs` | isolierte Instanz, Ports, Config, Env, eigener tmux-Socket |
| `scripts/lib/screenshot-fixtures.mjs` | Beispielprojekte, Git-Historie, Extension-Katalog, neutrale Shell |
| `scripts/lib/screenshot-seed.mjs` | Theme, Konten, CodexBar-Sync, Notizen, Projektaktivität |
| `scripts/lib/screenshot-codexbar-fixture.mjs` | erfundene Limits und Kosten |
| `scripts/lib/screenshot-metrics-warmup.mjs` | Messverlauf für das Dashboard |
| `scripts/lib/screenshot-metrics-fixture.mjs` | synthetischer Verlauf im Testmodus |
| `scripts/lib/screenshot-scale.mjs` | Zielgrößen, auf Linux über Pillow |

## Fallstricke

- **Leerer Messverlauf:** Die Fixture sammelt im Testmodus keinen Verlauf.
  `screenshot-metrics-fixture.mjs` ergänzt ihn für die Aufnahme. Ohne das
  bleibt die Dashboard-Kurve flach.
- **Version im Bild:** Die Statusleiste zeigt die Version der Fixture. Nach
  einem Versions-Bump den Temp-Build und die Fixture neu starten.
- **Einführungsdialog:** Der Capture-Kontext setzt `welcomeSeen` und schaltet
  Seitentipps aus. Sonst liegt der Dialog über jeder Aufnahme.
- **T3 und code-server:** Nur mit einer isolierten Instanz aufnehmen. Niemals
  den persönlichen code-server auf Port 8080 oder die laufende T3-Instanz
  verwenden. Ohne isolierte Instanz das vorhandene Bild behalten und melden.
- **Social Preview:** Kein Akzentpunkt vor „Companion-App zu T3 Code“. Die
  aktuelle Vorlage in `scripts/capture-social-preview.mjs` nicht wieder
  dekorieren.
- **README-Porträt:** Immer unter der H1, sonst schneidet die GitHub-Linie
  durch das Gesicht.
- **Skalierung:** `sips` gibt es nur auf macOS; auf Linux übernimmt Pillow.
  Kein Playwright-ffmpeg für PNG verwenden, es kann PNG nicht lesen.

## Bericht und Veröffentlichung

Am Ende berichten:

- welche Motive neu sind und welche unverändert blieben,
- die geprüften Maße,
- die Fixture-Version,
- Doku- und Landingpage-Build,
- was visuell nicht geprüft werden konnte.

Erst nach ausdrücklicher Freigabe committen und pushen. Keine Version und
keinen Release nur wegen Screenshots anlegen, außer der Nutzer verlangt es.

# Limit-Prognose

Erweiterung für OpenChamber (ab 2.6.0). Sie zeigt im Arbeitsstatus-Panel rechts, ob das 7-Tage-Limit eines Anbieters bei der aktuellen Nutzung bis zum Reset reicht.

## Was die Leiste zeigt

- **Volle Farbe:** schon verbraucht.
- **Helle Verlängerung:** was bis zum Reset noch dazukommt, wenn du im bisherigen Tempo weiterarbeitest.
- **Strich:** wie viel bei gleichmäßiger Nutzung bis jetzt dran wäre. Liegt die Füllung links davon, reicht das Limit. Er steht auch auf einer vollen Leiste: Was rechts davon liegt, ist die Zeit bis zum Reset.
- **Lücken (Tagesmarken):** teilen die Leiste in die sieben Tage seit dem Reset. Jeder Abschnitt ist das Budget eines Tages. Der Strich steht im Abschnitt des laufenden Tages. Reicht die Füllung über dessen Ende hinaus, nutzt du schon das Budget der folgenden Tage.
- **Farbe:** Grün reicht (Prognose unter 85 %). Gelb wird knapp (85 bis 100 %). Rot reicht nicht, darunter steht, ab wann das Limit leer ist.

Der Strich und der Tag im Hinweis folgen der Uhr, auch wenn das Neuladen fehlschlägt. Verbrauch und Prognose stammen dann vom letzten erfolgreichen Abruf. Nach einem Neustart kann die Erweiterung dafür den letzten Eintrag im lokalen Verlauf nutzen, solange das Limit noch läuft.

Das Tempo ist der Durchschnitt seit dem letzten Reset, Nächte und Pausen eingerechnet. Am ersten Tag nach einem Reset gibt es noch keine Prognose, die Leiste ist dann grau. Fährst du mit der Maus über ein Limit, erscheint ein Hinweis mit den genauen Zahlen, mit Tagesmarken auch der laufende Tag und wie vielen Tagen Budget der Verbrauch entspricht. Der Knopf im Kopf des Abschnitts lädt sofort neu.

## Mehrere Claude-Konten

OpenCode (ab 2.4) kann Claude Agent über mehrere Claude-Code-Anmeldungen führen, je eine in einem eigenen Ordner, und wechselt zum nächsten Konto, wenn eines sein Limit erreicht:

```jsonc
// ~/.config/opencode/opencode.json
{ "providers": { "claude-agent": { "settings": { "configDir": ["~/.claude", "~/.claude-2"] } } } }
```

Die Nutzung von OpenChamber liest davon nur ein Konto (`~/.claude`). Steht Claude in der Auswahl, zeigt der Abschnitt die übrigen Konten direkt darunter:

- **Woher die Werte kommen:** Jede Antwort von Claude Agent trägt die Limits ihres Kontos, und OpenCode legt sie in seiner Datenbank ab. Die Erweiterung liest von dort nur lesend die neueste Antwort je Konto. Von welchem Konto eine Antwort kam, erkennt sie an den Namen der Sitzungsdateien, die Claude Code im Ordner des Kontos ablegt. Anmeldedaten und Token liest sie nicht, und sie fragt bei Anthropic nichts selbst ab. Bei einem lange ruhenden Konto sieht sie nur nach, wann sich seine Datei `.credentials.json` zuletzt geändert hat.
- **Wenn OpenChamber `~/.claude` nicht lesen kann:** Ist dieses Konto abgemeldet, kommen auch seine Werte aus der letzten Antwort, und die übrigen Konten bleiben sichtbar. Hat es nur lange geruht, gilt der zuletzt gelesene Stand, bis eines seiner Limits zurückgesetzt wird, danach ebenfalls die letzte Antwort.
- **5-Stunden-Limit:** Für alle Claude-Konten gilt dieselbe Regel, auch für das, das OpenChamber liest: Meldet ein Konto ein 5-Stunden-Fenster, erscheint es mit Prognose ab dem ersten Siebtel (43 Minuten). Hat sein Plan keins, steht dort nur das 7-Tage-Limit. Ein 5-Stunden-Fenster, das gerade nicht läuft, heißt „frei“.
- **Ruhende Konten:** Ein Konto, über das gerade nichts läuft, verbraucht nichts. Sein letzter Stand bleibt deshalb bis zum Reset richtig, die Prognose rechnet mit der Pause. Ist der Stand älter als eine Viertelstunde, steht darüber, von wann er ist. Ein seither zurückgesetztes Fenster heißt „frei“. Die Woche läuft auch ohne Nutzung weiter. Wann sie endet, steht am Limit.
- **Neu anmelden, falls nötig:** Kam über ein Konto seit mehr als acht Tagen keine Antwort, steht darunter der Befehl, mit dem du es im Terminal neu anmeldest. Denn eine Anmeldung läuft nach einiger Zeit ab, und bei einem ruhenden Konto fällt das erst mit der nächsten Anfrage auf. An `~/.claude` steht er sofort, wenn OpenChamber dort keine Anmeldung findet. Nach dem Anmelden verschwindet der Hinweis beim nächsten Laden, auf dem Mac mit der nächsten Antwort.
- **aktiv:** markiert das Konto, über das neue Anfragen von OpenCode laufen.
- **Namen:** In den Einstellungen bekommt jedes Konto einen Namen, etwa „Pro“ und „Max“. Ohne Namen steht der Ordner da.

## Installation

Voraussetzung ist OpenChamber 2.6.0 oder neuer, als Desktop-App oder im Browser. Ab 2.7 folgt die Schrift der Erweiterung der von OpenChamber, mit 2.6 bleibt sie bei 100 %. Die gebauten Dateien liegen im Repo, ein Bauschritt ist nicht nötig.

1. Das Repo in einen Ordner deiner Wahl klonen: `git clone https://github.com/langfeld/openchamber-limit-prognose.git`
2. In OpenChamber: Einstellungen → Erweiterungen. Unter „Ordner, ZIP oder URL“ den Pfad eintragen oder „Ordner durchsuchen“, dann „Hinzufügen“.
3. Bei „Limit-Prognose“ auf „Berechtigungen prüfen“ und dann „Erlauben und aktivieren“. Die Erweiterung braucht ihren lokalen Dienst. `python3` nutzt er nur für die Anmeldung mit Desktop-Passwort.

Danach erscheint der Abschnitt „Limit-Prognose“ im Arbeitsstatus-Panel rechts.

## Mit Desktop-Passwort

Ist in OpenChamber ein Passwort für die Oberfläche gesetzt, braucht die Erweiterung unter Linux einmal eine Anmeldung: Öffne ihr Icon in der rechten Leiste, gib unter **OpenChamber → Desktop-Passwort** das Passwort ein und wähle **Verbinden**. Das Feld erscheint nur, wenn die Anmeldung fehlt. Ohne Passwort ist nichts einzurichten.

- OpenChamber legt **Limit-Prognose** als verbundenes Gerät an. Dessen Schlüssel gilt bis zum Widerruf und hat die Rechte eines Geräts, nicht nur Leserechte für die Nutzung. Die Erweiterung liest damit nur die Nutzung und widerruft ihn beim Trennen.
- Nur dieser Schlüssel kommt in den Linux-Schlüsselbund. Das Passwort und die kurzlebige Sitzung werden nicht gespeichert. **Zugang trennen** widerruft den Schlüssel und löscht ihn, der Verlauf bleibt erhalten.
- Bei einem gesperrten Schlüsselbund diesen entsperren und **Verbindung prüfen** wählen. Nach einem Widerruf neu verbinden.
- Nötig sind `python3`, `python3-gi`, `gir1.2-secret-1` und ein Schlüsselbund, etwa der von GNOME. Bevor das Passwort hinausgeht, prüft der Helfer über `/proc`, dass am lokalen Port die OpenChamber-App dieses Benutzers antwortet. Er folgt keinen Weiterleitungen und nutzt keinen Proxy.

## Einstellungen

Das Icon der Erweiterung in der rechten Leiste öffnet ihre Einstellungen. Jede Änderung gilt sofort.

- **Anbieter:** Anfangs dieselbe Auswahl wie im Abschnitt „Nutzung“. Sobald du hier etwas änderst, gilt die eigene Auswahl. „Auswahl aus ‚Nutzung‘ übernehmen“ stellt das zurück. Der Abschnitt zeigt nur Anbieter, die ein Wochenlimit melden.
- **Claude-Konten:** Bei mehreren Konten kannst du jedes einzeln ein- und ausblenden. Entferne etwa das Häkchen bei „Claude Max“, um nur dieses Konto auszublenden. Setze es wieder, um das Konto erneut zu sehen. Der Name und die Auswahl gelten für den jeweiligen Ordner, auch bei Verknüpfungen. OpenCode kann weiterhin zwischen allen Konten wechseln.
- **Modell-Limits:** Manche Pläne haben für einzelne Modelle ein eigenes Wochenlimit, bei Claude etwa für Fable. Ohne Häkchen fehlt es im Abschnitt, der Verlauf zeichnet es weiter auf. Zur Wahl stehen die unter „Nutzung“ ausgewählten Modelle, ohne Auswahl dort alle gemeldeten. OpenChamber meldet solche Limits nur für das Konto, das es selbst liest.
- **Leistenhöhe:** 4 px entspricht der Leiste unter „Kontext“.
- **Tagesmarken:** schalten die Lücken für die Tage seit dem Reset ein oder aus. Ab Werk an.
- **Neu laden alle:** 5 bis 60 Minuten. Nach einem Fehler, nach einem Kontowechsel und wenn eine Prognose beginnt, lädt der Abschnitt von selbst früher.
- **Verlauf dauerhaft speichern:** Unter „Aktualisierung“, ab Werk an. Ausschalten stoppt neue Einträge. Die Live-Prognose läuft weiter, bisherige Einträge bleiben erhalten.

Schrift und Abstände stellst du nicht hier ein, sie folgen OpenChamber. Die Schrift übernimmt die Erweiterung aus „Schriftgröße der Benutzeroberfläche“, auch wenn du sie änderst, während sie läuft. Die Abstände errechnet sie aus der Breite des Panels, die mit der Einstellung „Abstände“ wächst.

## Lokaler Verlauf

Bei einem erfolgreichen Abruf speichert die Erweiterung den Stand des Anbieters, wenn sich Verbrauch, Reset-Termin oder angezeigte Limitfenster geändert haben. Sonst genügt etwa ein Eintrag pro Stunde und Limit. Dafür fragt sie nicht häufiger ab. Zwischen zwei Abrufen kennt sie den genauen Zeitpunkt einer Änderung nicht.

`daten/verlauf.jsonl` im Erweiterungsordner enthält je Limit eine Zeile mit Zeitpunkt, Anbieter, Limit, Verbrauch, Prognose und Reset-Termin. Sie enthält keine Chattexte oder Zugangsdaten. Die Erweiterung hängt neue Messungen an und löscht alte nicht automatisch. Bei einem Ordnerwechsel nimm den Ordner `daten/` mit.

## Aufbau

| Teil | Aufgabe |
| --- | --- |
| `package.json` | Manifest für OpenChamber, Bau- und Testbefehle |
| `service/main.js` | Kleiner Dienst, den OpenChamber startet. Er liest Port und Auswahl aus `~/.config/openchamber/settings.json` und `preferences.json`, fragt die Nutzung bei OpenChamber selbst ab (`/api/quota/…`) und verwaltet die Einstellungen. |
| `service/forecast.js` | Die Rechnung |
| `service/claude-agent.js` | Weitere Claude-Konten: Ordner aus der Konfiguration von OpenCode, Limits aus dessen Datenbank (nur lesend, `node:sqlite`), aktives Konto |
| `service/access.py` | Anmeldung mit Desktop-Passwort: Geräteschlüssel anlegen, im Schlüsselbund halten, widerrufen und damit die Nutzung lesen |
| `service/settings.js` | Die Einstellungen und ihre erlaubten Werte |
| `src/` | Abschnitt (`status.js`, Leiste in `render.js`, Tagesmarken in `day-marks.js`) und Einstellungs-Panel (`panel.js`). `status/main.js` und `panel/main.js` werden daraus gebaut. |
| `daten/einstellungen.json` | Deine Einstellungen. Legt der Dienst an, gehört nicht ins Repo. |
| `daten/verlauf.jsonl` | Optionaler lokaler Verlauf für spätere Auswertungen. Legt der Dienst an, gehört nicht ins Repo. |
| `test/` | Tests für Rechnung, Dienst, Anmeldung, Einstellungen, Größen und Tagesmarken |
| `preview/` | Vorschau ohne OpenChamber, nur zum Entwickeln |

Zum Entwickeln einmal `npm install`. Nach einer Änderung an `src/`: `npm run build`. OpenChamber lädt Ordner-Erweiterungen danach von selbst neu. Tests: `npm test`, für die Anmeldung mit Python ab 3.11.

## Grenzen

- Der Dienst nutzt OpenChamber-intern `/api/quota/…`, keine offizielle Schnittstelle für Erweiterungen. Ändert ein Update sie, zeigt der Abschnitt einen Fehler, bis die Erweiterung angepasst ist. Dasselbe gilt für die Maße des Panels (300 px breit), aus denen die Abstände errechnet werden.
- Im Kopf eines Abschnitts erlaubt OpenChamber Erweiterungen nur Text. Deshalb steht dort ein ähnliches Schriftzeichen statt des Icons aus „Nutzung“. Android kennt es nicht, dort erscheint ↻.
- Mit einem Passwort für die Oberfläche bekommt der Dienst nur Werte, wenn er sich anmelden kann. Das geht mit der Desktop-App unter Linux, unter Windows und macOS nicht.
- Jede Abfrage geht bis zum Anbieter durch. Der Dienst hält Antworten deshalb 5 Minuten vor und lädt über den Knopf höchstens alle 30 Sekunden neu.
- Weitere Claude-Konten liest die Erweiterung aus der Datenbank von OpenCode (`~/.local/share/opencode/opencode.db`) und den Namen der Sitzungsdateien von Claude Code. Beides sind interne Formate, keine Schnittstellen. Ändert ein Update die Datenbank, steht bei diesen Konten „Datenbank von OpenCode nicht lesbar“, bis die Erweiterung angepasst ist. Die letzte Antwort eines Kontos sucht sie ab dessen letzter Nutzung 8 Tage zurück. Nutzung außerhalb von OpenCode, etwa auf claude.ai, zeigt erst die nächste Antwort über OpenCode.
- Die Prognose rechnet linear: Verbrauch geteilt durch verstrichene Zeit. Eine ähnliche Prognose hat OpenChamber im August 2026 wegen schlechter Treffer nicht wieder aufgenommen (#2942). Der Verlauf in `daten/` soll zeigen, wie gut diese hier bei dir trifft.

## Entfernen

Mit Desktop-Passwort zuerst in den Einstellungen der Erweiterung **Zugang trennen** wählen, sonst bleibt ihr Geräteschlüssel gültig. Dann Einstellungen → Erweiterungen → Limit-Prognose → Entfernen. Der Ordner bleibt dabei liegen.

## Fremde Bestandteile

- `status/main.js` und `panel/main.js` enthalten gebündelt [@openchamber/sdk](https://www.npmjs.com/package/@openchamber/sdk), MIT-Lizenz, Copyright (c) 2025 Bohdan Triapitsyn.
- Das Neuladen-Icon stammt aus [Remix Icon](https://remixicon.com) (`refresh-line`), wie in OpenChamber.
- Die Anbieter-Logos sind Marken von Anthropic, OpenAI und OpenCode. Sie stehen hier nur zur Kennzeichnung, wie in OpenChamber, aus dem sie stammen (MIT-Lizenz, Copyright (c) 2025 Bohdan Triapitsyn), und von models.dev.
